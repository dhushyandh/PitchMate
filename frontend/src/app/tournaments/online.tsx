import { assignedFixtures } from '../../lib/tournament-access';
import {Bracket} from '../../components/CompetitionInsights';
import { usePull } from '../../components/Refresh';
import {ManualPairing} from '../../components/ManualPairing';
import { useMemo, useState } from 'react';
import { FlatList, Text, View, ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  FixtureFilters,
  TournamentAction,
  TournamentBanner,
} from '../../components/TournamentLayout';
import { useCloud } from '../../lib/cloud';
import { livePath, useLiveResource } from '../../lib/live-tournament';
import { formatLabel, groupStandings, slotLabel, type Tournament } from '../../../../shared/tournament/index';
import { deriveTournamentStatus, getNextActionHint } from '../../../../shared/tournament/lifecycle';
import { oversText } from '../../../../shared/scoring-engine/index';
import type { LiveFixture, LiveTournamentDetail } from '../../../../shared/live-tournament/types';
import {
  Action,
  Back,
  Badge,
  Body,
  Card,
  Chip,
  Empty,
  Heading,
  IconButton,
  Loading,
  Screen,
  s,
} from '../../components/ui';
import { useTheme } from '../../lib/theme';
import { LeaderCard, Standings } from '../../components/TournamentStats';
import { PlayoffPath } from '../../components/PlayoffPath';
import { useShareStudio } from '../../lib/share-studio';
const status: Record<LiveFixture['status'], string> = {
  waiting: 'Waiting',
  ready: 'Upcoming',
  live: 'Live',
  completed: 'Completed',
  'no-result': 'No result',
  bye: 'Bye',
  'tie-break': 'Tie-break needed',
  review: 'Review',
};
export default function OnlineTournament() {
  const { id } = useLocalSearchParams<{ id: string }>(),
    { session, loading } = useCloud();
  if (loading) return <Loading />;
  if (!session)
    return (
      <Screen>
        <Back title="Live tournament" />
        <Body>Sign in to open this tournament.</Body>
        <Action label="Sign in from Profile" onPress={() => router.push('/(tabs)/profile')} />
      </Screen>
    );
  return <Detail key={session.user.id + ':' + id} id={id} token={session.access_token} />;
}
const same = (a: LiveTournamentDetail, b: LiveTournamentDetail) =>
  a.revision === b.revision &&
  a.role === b.role &&
  a.fixtures.length === b.fixtures.length &&
  a.fixtures.every(
    (f, n) =>
      f.key === b.fixtures[n]?.key &&
      f.assignedToMe === b.fixtures[n]?.assignedToMe &&
      f.version === b.fixtures[n]?.version &&
      f.canScore === b.fixtures[n]?.canScore &&
      f.pendingInvite === b.fixtures[n]?.pendingInvite
  );
function Detail({ id, token }: { id: string; token: string }) {
  const pull = usePull();
  const { palette } = useTheme();
  const resource = useLiveResource<LiveTournamentDetail>(livePath(id), token, 8000, same),
    d = resource.value,
    studio = useShareStudio();
  const [tab, setTab] = useState<'Overview' | 'Fixtures' | 'Table' | 'Teams' | 'Leaders' | 'More'>('Overview'),
    [filter, setFilter] = useState<'All' | 'My fixtures' | 'Live' | 'Results' | 'Playoffs'>('All'),
    [stat, setStat] = useState<'Runs' | 'Wickets'>('Runs');
  const fixtures = useMemo(
    () =>
      d?.fixtures.filter((f) =>
        filter === 'Playoffs'
          ? f.stage !== 'league'
          : filter === 'All' ||
            (filter === 'My fixtures' && f.canScore) ||
            (filter === 'Live' && f.status === 'live') ||
            (filter === 'Results' && ['completed', 'no-result', 'bye', 'tie-break'].includes(f.status))
      ) ?? [],
    [d, filter]
  );
  const leaders = useMemo(
    () =>
      d?.leaders
        .filter((x) => (stat === 'Runs' ? x.batted : x.bowled))
        .sort((a, b) =>
          stat === 'Runs'
            ? b.runs - a.runs || b.highScore - a.highScore || a.balls - b.balls || a.name.localeCompare(b.name)
            : b.wickets - a.wickets ||
              (a.bowledBalls ? a.conceded / a.bowledBalls : Infinity) -
                (b.bowledBalls ? b.conceded / b.bowledBalls : Infinity) ||
              a.name.localeCompare(b.name)
        ) ?? [],
    [d, stat]
  );
  if (!d)
    return resource.error ? (
      <Screen>
        <Back title="Live tournament" />
        <Body>{resource.error}</Body>
        <Action secondary label="View tournament" onPress={()=>router.replace({pathname:'/tournaments/public',params:{id}})} />
        <Action label="Retry" onPress={() => void resource.refresh()} />
      </Screen>
    ) : (
      <Loading />
    );
  if (d.id !== id || d.role !== 'owner') {
    const assignments = d.id === id ? assignedFixtures(d) : [];
    return (
      <Screen>
        <Back title="My fixtures" />
        <Heading>{d.tournament.name}</Heading>
        {resource.error && <Body>Reconnecting…</Body>}
        {!assignments.length && <Body>No fixtures assigned to you right now.</Body>}
        {assignments.map(f => (
          <Card key={f.key} style={{gap: 9}}>
            <Body muted>{f.roundLabel} · {status[f.status]}</Body>
            <Heading>{f.teams[0]?.name ?? slotLabel(f.a)} vs {f.teams[1]?.name ?? slotLabel(f.b)}</Heading>
            <Body muted>{[f.edit.date, f.edit.time, f.edit.ground || d.tournament.ground].filter(Boolean).join(' · ') || 'Schedule pending'}</Body>
            <Action label={f.canScore && ['ready','live'].includes(f.status)
              ? f.started ? 'Continue scoring' : 'Set up match' : 'View fixture'}
              onPress={() => router.push({pathname:'/tournaments/online-fixture',params:{id,fixture:f.key}})} />
          </Card>
        ))}
        {d.public && <Action secondary label="View tournament" onPress={() =>
          router.push({pathname:'/tournaments/public',params:{id}})} />}
      </Screen>
    );
  }
  const t = d.tournament;
  const tabs =
    t.format === 'knockout'
      ? (['Overview', 'Fixtures', 'Teams', 'Leaders', 'More'] as const)
      : (['Overview', 'Fixtures', 'Table', 'Teams', 'Leaders', 'More'] as const);
  const posters = () =>
    studio.openTournament({
      name: t.name,
      format: t.format,
      completed: d.completed,
      total: d.total,
      finished: d.finished,
      champion: d.champion,
      table: d.table,
      leaders: d.leaders,
      origin: 'online',
    });
  const liveStatus = deriveTournamentStatus(t, { finished: d.finished, completed: d.completed, total: d.total });
  const pendingEntries = t.entries?.filter((e) => e.status === 'pending').length ?? 0;
  const unscheduledCount = d.fixtures.filter((f) => f.status !== 'bye' && !f.edit.date).length;
  const nextHint = getNextActionHint(liveStatus, {
    teamCount: t.phase === 'registration' ? t.entries?.filter(e => e.status === 'approved').length ?? 0 : t.teams.length,
    completed: d.completed,
    total: d.total,
    pendingApplications: pendingEntries,
    unscheduledCount,
    needsTieBreak: d.fixtures.some((f) => f.status === 'tie-break'),
  });
  const handleNextAction = () => {
    if (nextHint.target === 'manage' || liveStatus === 'SCHEDULED') {
      router.push({pathname:'/tournaments/manage',params:{id,area:t.phase === 'registration' ? 'teams' : 'home'}});
    }
    else if (nextHint.target === 'fixtures') setTab('Fixtures');
    else if (nextHint.target === 'table') setTab('Table');
    else if (nextHint.target === 'awards') router.push({ pathname: '/tournaments/community', params: { id, name:t.name, tab:'awards' } });
    else if (nextHint.target === 'edit') router.push({ pathname: '/tournaments/settings-v3', params: { id } });
  };
  const header = (
    <View style={{ gap: 10 }}>
      <TournamentBanner event={t} summary={d} role="Organizer" />
      {tab === 'Overview' && nextHint.target !== 'none' && (
        <Card style={{ gap: 8, padding: 13 }}>
          <Heading>{nextHint.title}</Heading>
          <Body muted>{liveStatus === 'SCHEDULED'
            ? 'Check the schedule and start the tournament when ready.' : nextHint.detail}</Body>
          <Action label={liveStatus === 'SCHEDULED' ? 'Review and start' : nextHint.actionLabel}
            icon="arrow-forward-outline" onPress={handleNextAction} />
        </Card>
      )}
      {resource.error && (
        <Card style={{ padding: 10 }}>
          <Body muted>Reconnecting · last known scores</Body>
        </Card>
      )}
      <View style={{ flexDirection: 'row', gap: 7 }}>
        <TournamentAction label="Manage" icon="options-outline"
          onPress={() => router.push({pathname:'/tournaments/manage',params:{id}})} />
        <TournamentAction label="Public view" icon="eye-outline"
          onPress={() => router.push({pathname:'/tournaments/public',params:{id}})} />
      </View>
      {t.phase !== 'registration' && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {tabs.map((item) => (
            <Chip
              key={item}
              label={item === 'Fixtures' ? 'Matches' : item === 'Leaders' ? 'Stats' : item}
              selected={tab === item}
              onPress={() => setTab(item)}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
  return (
    <Screen scroll={false}>
      <Back
        title="Live tournament"
        right={
          <IconButton label="Refresh tournament" icon="refresh-outline" onPress={() => void resource.refresh()} />
        }
      />

      {t.phase === 'registration' ? (
        <ScrollView {...pull} contentContainerStyle={{ gap: 12, paddingBottom: 25 }}>
          {header}
          <TournamentDetailsCard t={t} approvedCount={t.entries?.filter((e) => e.status === 'approved').length ?? 0} fixtures={d.fixtures} />
        </ScrollView>
      ) : tab === 'Overview' ? (
        <ScrollView {...pull} contentContainerStyle={{ gap: 12, paddingBottom: 28 }}>
          {header}
          <Card style={{ gap: 8 }}>
            <View style={s.between}>
              <Heading>Competition progress</Heading>
              <Text style={{ fontSize: 12, fontWeight: '800', color: palette.accent }}>
                {d.completed}/{d.total} resolved
              </Text>
            </View>
            <View style={{ height: 8, backgroundColor: palette.chipBg, borderRadius: 6, overflow: 'hidden' }}>
              <View
                style={{
                  height: 8,
                  width: `${Math.round((d.completed / Math.max(1, d.total)) * 100)}%`,
                  backgroundColor: palette.accent,
                }}
              />
            </View>
            <Body muted>{t.teams.length} teams · {t.overs} overs · Public</Body>
          </Card>
          <TournamentDetailsCard t={t} approvedCount={t.teams.length} fixtures={d.fixtures} />
          {d.fixtures.some((f) => f.status === 'live') && (
            <Card style={{ gap: 8 }}>
              <Heading>Live now</Heading>
              {d.fixtures.filter((f) => f.status === 'live').slice(0, 4).map((f) => (
                <Action
                  key={f.key}
                  secondary
                  icon="radio-outline"
                  label={`${f.teams[0]?.name ?? slotLabel(f.a)} vs ${f.teams[1]?.name ?? slotLabel(f.b)}`}
                  onPress={() => router.push({ pathname: '/tournaments/online-fixture', params: { id, fixture: f.key } })}
                />
              ))}
            </Card>
          )}
          {d.fixtures.some((f) => f.status === 'ready') && (
            <Card style={{ gap: 8 }}>
              <Heading>Up next</Heading>
              {d.fixtures.filter((f) => f.status === 'ready').slice(0, 4).map((f) => (
                <Action
                  key={f.key}
                  secondary
                  label={`${f.roundLabel}: ${f.teams[0]?.name ?? slotLabel(f.a)} vs ${f.teams[1]?.name ?? slotLabel(f.b)}`}
                  onPress={() => router.push({ pathname: '/tournaments/online-fixture', params: { id, fixture: f.key } })}
                />
              ))}
            </Card>
          )}
        </ScrollView>
      ) : tab === 'Teams' ? (
        <ScrollView {...pull} contentContainerStyle={{ gap: 10, paddingBottom: 28 }}>
          {header}
          {t.teams.length === 0 ? (
            <Empty title="No teams yet" detail="Approve registrations to populate tournament teams." />
          ) : (
            t.teams.map((team) => (
              <Card key={team.id} style={{ gap: 6 }}>
                <View style={s.row}>
                  <Badge team={team} size={42} />
                  <View style={{ flex: 1 }}>
                    <Heading>{team.name}</Heading>
                    <Body muted>
                      {team.players.length} players
                      {team.captain ? ` · C: ${team.captain}` : ''}
                      {team.keeper ? ` · WK: ${team.keeper}` : ''}
                    </Body>
                  </View>
                </View>
              </Card>
            ))
          )}
        </ScrollView>
      ) : tab === 'More' ? (
        <ScrollView {...pull} contentContainerStyle={{ gap: 10, paddingBottom: 28 }}>
          {header}
          <Card style={{ gap: 9 }}>
            <Heading>Tournament tools</Heading>
            <Action secondary icon="people-outline" label="Teams & discipline" onPress={() => router.push({ pathname: '/tournaments/manage', params: { id, area:'teams' } })} />
            <Action secondary icon="settings-outline" label="Tournament settings" onPress={() => router.push({ pathname: '/tournaments/settings-v3', params: { id } })} />
            <Action secondary icon="megaphone-outline" label="Grounds, officials & updates" onPress={() => router.push({ pathname: '/tournaments/community', params: { id, name: t.name } })} />
            <Action secondary icon="trophy-outline" label="Awards & honors" onPress={() => router.push({ pathname: '/tournaments/community', params: { id, name:t.name, tab:'awards' } })} />
            <Action secondary icon="image-outline" label="Shareable posters" onPress={posters} />
            <Action secondary icon="radio-outline" label="Watch live matches" onPress={() => router.push({ pathname: '/live-matches', params: { tournamentId: id, name: t.name } })} />
          </Card>
        </ScrollView>
      ) : tab === 'Fixtures' ? (
        <FlatList
          {...pull}
          data={fixtures}
          keyExtractor={(f) => f.key}
          contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
          initialNumToRender={4}
          windowSize={5}
          ListHeaderComponent={
            <View style={{ gap: 10 }}>
              {header}
              <ManualPairing detail={d}/>
              <Bracket fixtures={d.fixtures}/>
              <FixtureFilters
                items={
                  [
                    'All',
                    'My fixtures',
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
          renderItem={({ item: f }) => (
            <Card style={{ gap: 10, padding: 14 }}>
              <View style={s.between}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '800',
                    color: f.status === 'live' ? palette.green : palette.accent,
                  }}
                >
                  {f.roundLabel} · {status[f.status]}
                </Text>
                <Text style={{ fontSize: 11, color: palette.sub }}>
                  {f.edit.date ?? 'Unscheduled'} {f.edit.time ?? ''}
                </Text>
              </View>
              {f.teams.map((team, n) => {
                const inn = f.score?.innings.find((i) => i.batting === n);
                return (
                  <View key={n} style={s.row}>
                    {team ? (
                      <Badge team={team} size={35} />
                    ) : (
                      <Ionicons name="people-outline" size={32} color={palette.sub} />
                    )}
                    <Text style={{ flex: 1, fontWeight: '700', color: palette.ink }}>
                      {team?.name ?? slotLabel(n === 0 ? f.a : f.b)}
                    </Text>
                    {inn && (
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 18, fontWeight: '800', color: palette.ink }}>
                          {inn.runs}/{inn.wickets}
                        </Text>
                        <Text style={{ fontSize: 11, color: palette.sub }}>{oversText(inn.balls)} ov</Text>
                      </View>
                    )}
                  </View>
                );
              })}
              {(f.reason || f.score?.result) && <Body muted>{f.reason || f.score?.result}</Body>}
              <Body muted>
                {f.canScore ? 'You have scoring access' : f.assigned ? 'Scorer assigned' : 'Organizer scores'}
              </Body>
              <Action
                label={
                  f.canScore && ['ready', 'live'].includes(f.status)
                    ? 'Open fixture'
                    : f.started
                      ? 'View fixture'
                      : 'Fixture details'
                }
                icon="clipboard-outline"
                secondary={!f.canScore}
                onPress={() =>
                  router.push({ pathname: '/tournaments/online-fixture', params: { id, fixture: f.key } })
                }
              />
            </Card>
          )}
          ListEmptyComponent={<Empty title="No matching fixtures" detail="Choose another filter." />}
        />
      ) : tab === 'Table' ? (
        <ScrollView {...pull} contentContainerStyle={{ gap: 10, paddingBottom: 20 }}>
          {header}
          <Heading>Points table</Heading>
           {t.format==='group-knockout'?groupStandings(t,d).map(g=><View key={g.group}><Heading>{g.label}</Heading><Standings rows={g.rows} cut={2}/></View>):<Standings
            cut={['league-semis', 'league-playoffs'].includes(t.format) ? 4 : t.format === 'league' ? 1 : 2}
            rows={d.table}
          />}
          {['league-semis', 'league-playoffs'].includes(t.format) && <PlayoffPath fixtures={d.fixtures} />}
          <Body muted>
            Win 2 · Tie / no result 1 · Loss 0 · {t.rules ? 'Wins, NRR, head-to-head, seed' : 'NRR, wins, seed'}
          </Body>
        </ScrollView>
      ) : (
        <FlatList
          {...pull}
          data={leaders}
          keyExtractor={(p) => p.key}
          contentContainerStyle={{ gap: 10, paddingBottom: 20 }}
          ListHeaderComponent={
            <View style={{ gap: 10 }}>
              {header}
              <View style={s.row}>
                <Chip label="Most runs" selected={stat === 'Runs'} onPress={() => setStat('Runs')} />
                <Chip label="Most wickets" selected={stat === 'Wickets'} onPress={() => setStat('Wickets')} />
              </View>
            </View>
          }
          renderItem={({ item, index }) => <LeaderCard p={item} rank={index + 1} mode={stat} />}
          ListEmptyComponent={
            <Empty title="No recorded performances" detail="Complete a fixture to see the leaders." />
          }
        />
      )}
    </Screen>
  );
}

function TournamentDetailsCard({ t, approvedCount, fixtures }: { t: Tournament; approvedCount: number; fixtures: LiveFixture[] }) {
  const { palette } = useTheme();
  const tiles: [React.ComponentProps<typeof Ionicons>['name'], string, string][] = [
    ['trophy-outline', 'Format', formatLabel(t.format)],
    ['timer-outline', 'Overs', `${t.overs} per innings`],
    ['people-outline', 'Squad size', `11–${t.squadSize ?? 15} players`],
    ['shield-checkmark-outline', 'Teams', t.maxTeams ? `${approvedCount} / ${t.maxTeams}` : `${approvedCount} teams`],
  ];
  const d = { fixtures };
  const scheduledDates = d.fixtures.map((f) => f.edit.date).filter((x): x is string => !!x).sort();
  const startDateLabel = (t as Tournament & { startDate?: string }).startDate || scheduledDates[0];
  const endDateLabel = (t as Tournament & { endDate?: string }).endDate || (scheduledDates.length > 1 ? scheduledDates[scheduledDates.length - 1] : undefined);
  const rows: [string, string][] = [];
  if (t.ground) rows.push(['Venue', t.ground]);
  if (startDateLabel) rows.push(['Start date', startDateLabel]);
  if (endDateLabel) rows.push(['End date', endDateLabel]);
  if (t.timeZone) rows.push(['Time zone', t.timeZone]);
  if (t.regStartDate) rows.push(['Registration opens', t.regStartDate]);
  if (t.registrationDeadline) rows.push(['Registration closes', new Date(t.registrationDeadline).toLocaleDateString()]);
  if (t.eligibility) rows.push(['Eligibility', t.eligibility]);
  if (t.instructions) rows.push(['Instructions', t.instructions]);
  rows.push(['Points system', 'Win 2 · Tie / NR 1 · Loss 0 · Ranked by NRR']);

  return (
    <Card style={{ gap: 12, padding: 14 }}>
      <View style={s.between}>
        <Heading>Tournament setup</Heading>
        <Text style={{ fontSize: 11, fontWeight: '700', color: palette.accent }}>5-step summary</Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {tiles.map(([icon, label, value]) => (
          <View
            key={label}
            style={{
              width: '48%',
              flexGrow: 1,
              backgroundColor: palette.chipBg,
              borderRadius: 14,
              padding: 10,
              gap: 3,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Ionicons name={icon} size={14} color={palette.accent} />
              <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>{label}</Text>
            </View>
            <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.ink }} numberOfLines={1}>
              {value}
            </Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: palette.divider, paddingTop: 10 }}>
        {rows.map(([label, value]) => (
          <View key={label} style={{ gap: 2 }}>
            <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>{label}</Text>
            <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>{value}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
