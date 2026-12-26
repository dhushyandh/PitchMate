import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {

  deduplicatePerformances,
  filterPerformances,
  formatOversCompact,
  summarizeCareerV3,
  type CareerSourceFilter,
} from '../../../shared/scoring-engine/career-v3';
import { localPlayerCareer } from '../../../shared/scoring-engine/analytics';

import type { Performance, PlayerPage } from '../../../shared/cricket/types';
import { CareerCharts } from '../components/CareerCharts';
import { Back, Body, Card, Chip, Empty, Heading, Screen, s } from '../components/ui';
import { api, supabase, useCloud } from '../lib/cloud';
import { useData } from '../lib/data';
import { useTheme } from '../lib/theme';

type DateRange = 'all' | '30d' | '90d';

export default function CareerAnalyticsScreen() {
  const {session}=useCloud();
  return <CareerView key={session?.user.id ?? 'local'}/>;
}
function CareerView() {
  const { palette } = useTheme();
  const { data } = useData();
  const { session } = useCloud();
  const [verifiedPage, setVerifiedPage] = useState<PlayerPage | null>(null);
  const token = session?.access_token;

  const [retry, setRetry] = useState(0);
  const [sync, setSync] = useState<'loading'|'ready'|'failed'>(token ? 'loading' : 'ready');
  useFocusEffect(useCallback(() => {
    void retry;
    let alive = true;
    if (!token) return;
    setSync('loading');
    async function history() {
      if (!supabase || !token) throw Error('Offline');
      const page = await api<PlayerPage>('/cricket/profile', {token});
      const rows: Performance[] = [];
      while (alive) {
        const last = rows.at(-1);
        const {data, error} = await supabase.rpc('pm_my_history', {
          before_date:last?.date ?? null, before_id:last?.matchId ?? null
        });
        if(error || !Array.isArray(data)) throw Error('History unavailable');
        rows.push(...data);
        if(data.length < 100) break;
      }
      if(!alive) return;
      if(new Set(rows.map(r=>r.matchId)).size !== page.stats.matches || rows.length !== page.stats.matches)
        throw Error('History changed');
      setVerifiedPage({...page, stats:{...page.stats,recent:rows}});
      setSync('ready');
    }
    void history().catch(()=>{if(alive)setSync('failed')});
    return ()=>{alive=false};
  },[token,retry]));

  const [tab, setTab] = useState<'Stats' | 'Charts'>('Stats');
  const [source, setSource] = useState<CareerSourceFilter>(token?'overall':'local');
  const [team, setTeam] = useState('');
  const [formatOvers] = useState<'all' | 'short' | 'medium' | 'long'>('all');
  const [range, setRange] = useState<DateRange>('all');

  const trackedName = (session?.user.user_metadata?.full_name as string | undefined) || data.name || '';

  // Collect local completed performances for the tracked player
  const localPerfs = useMemo<Performance[]>(() => {
    if (!trackedName) return [];
    const career = localPlayerCareer(data.matches, trackedName, data.playerLinks);
    return career.history.map((r) => ({
      matchId: r.matchId,
      team: r.team,
      opponent: r.opponent,
      date: r.date,
      result: r.result,
      runs: r.runs,
      balls: r.balls,
      wickets: r.wickets,
      bowledBalls: r.bowledBalls,
      conceded: r.conceded,
      fours: r.fours,
      sixes: r.sixes,
      batted: r.batted,
      notOut:r.batted&&!r.dismissed,
      bowled: r.bowled,
    }));
  }, [data.matches, trackedName, data.playerLinks]);

  const verifiedPerfs = useMemo<Performance[]>(
    () => verifiedPage?.stats.recent ?? [],
    [verifiedPage]
  );

  const merged = useMemo(() => deduplicatePerformances(localPerfs, verifiedPerfs), [localPerfs, verifiedPerfs]);

  const teams = useMemo(() => [...new Set(merged.map((p) => p.team))].sort(), [merged]);

  const dateFrom = useMemo(() => {
    if (range === 'all') return undefined;
    const days = range === '30d' ? 30 : 90;
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString().slice(0, 10);
  }, [range]);

  const filtered = useMemo(
    () => filterPerformances(merged, { source, team: team || undefined, formatOvers, dateFrom }),
    [merged, source, team, formatOvers, dateFrom]
  );

  const summary = useMemo(() => summarizeCareerV3(filtered), [filtered]);
  const authoritativeVerified =
    source === 'verified' && !team && !dateFrom && formatOvers === 'all' && verifiedPage?.stats
      ? verifiedPage.stats
      : null;
  const displayMatches = authoritativeVerified ? authoritativeVerified.matches : summary.matches;
  const displayRuns = authoritativeVerified ? authoritativeVerified.runs : summary.runs;
  const displayHighScore = authoritativeVerified ? authoritativeVerified.highScore : summary.highScore;
  const displayFours = authoritativeVerified ? authoritativeVerified.fours : summary.fours;
  const displaySixes = authoritativeVerified ? authoritativeVerified.sixes : summary.sixes;
  const displaySR = authoritativeVerified
    ? authoritativeVerified.balls > 0
      ? ((authoritativeVerified.runs * 100) / authoritativeVerified.balls).toFixed(1)
      : '—'
    : summary.strikeRate !== null
      ? summary.strikeRate.toFixed(1)
      : '—';
  const displayWickets = authoritativeVerified ? authoritativeVerified.wickets : summary.wickets;
  const displayBowledBalls = authoritativeVerified ? authoritativeVerified.bowledBalls : summary.bowledBalls;
  const displayConceded = authoritativeVerified ? authoritativeVerified.conceded : summary.conceded;
  const displayEconomy = authoritativeVerified
    ? authoritativeVerified.bowledBalls > 0
      ? ((authoritativeVerified.conceded * 6) / authoritativeVerified.bowledBalls).toFixed(2)
      : '—'
    : summary.economy !== null
      ? summary.economy.toFixed(2)
      : '—';

  const statGrid = (items: [string, string][]) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map(([label, val]) => (
        <View
          key={label}
          style={{
            width: '31%',
            minWidth: 92,
            flexGrow: 1,
            backgroundColor: palette.chipBg,
            borderRadius: 14,
            padding: 10,
            gap: 2,
          }}
        >
          <Text style={{ fontSize: 10.5, fontWeight: '700', color: palette.sub }}>{label}</Text>
          <Text style={{ fontSize: 16, fontWeight: '800', color: palette.ink }}>{val}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <Screen compact>
      <Back title="Career & Analytics" />
      {sync==='loading' && <Body muted>Updating verified history…</Body>}
      {sync==='failed' && <Chip label={verifiedPage?'Showing saved results · Retry':'Verified history unavailable · Retry'} selected={false} onPress={()=>setRetry(n=>n+1)}/>}

      <View style={s.row}>
        {(['Stats', 'Charts'] as const).map((t) => (
          <Chip key={t} label={t} selected={tab === t} onPress={() => setTab(t)} />
        ))}
      </View>


        <View style={{ gap: 8 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {(['overall', 'local', 'verified'] as const).filter(src=>token||src==='local').map((src) => (
              <Chip
                key={src}
                label={src === 'overall' ? 'Overall' : src === 'local' ? 'Local' : 'Verified'}
                selected={source === src}
                onPress={() => setSource(src)}
              />
            ))}
            {(['all', '30d', '90d'] as const).map((r) => (
              <Chip
                key={r}
                label={r === 'all' ? 'All time' : `Last ${r}`}
                selected={range === r}
                onPress={() => setRange(r)}
              />
            ))}
          </ScrollView>

          {teams.length > 1 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <Chip label="All teams" selected={!team} onPress={() => setTeam('')} />
              {teams.map((t) => (
                <Chip key={t} label={t} selected={team === t} onPress={() => setTeam(team === t ? '' : t)} />
              ))}
            </ScrollView>
          )}
        </View>

      {tab === 'Stats' &&
        (summary.matches === 0 ? (
          <Empty title="No matching records" detail="Complete a match or adjust filters to view career statistics." />
        ) : (
          <View style={{ gap: 12 }}>
            <Card style={{ gap: 10 }}>
              <Heading>Batting</Heading>
              {statGrid([
                ['Matches', String(displayMatches)],
                ['Innings', String(summary.innings)],
                ['Runs', String(displayRuns)],
                ['High score', String(displayHighScore)],
                ['Average', summary.battingAvg !== null ? summary.battingAvg.toFixed(2) : '—'],
                ['Strike rate', displaySR],
                ['4s / 6s', `${displayFours}/${displaySixes}`],
                ['Boundary %', summary.boundaryPct !== null ? `${summary.boundaryPct}%` : '—'],
                ['Not outs', String(summary.notOuts)],
              ])}
            </Card>
            <Card style={{ gap: 10 }}>
              <Heading>Bowling</Heading>
              {statGrid([
                ['Overs', formatOversCompact(displayBowledBalls)],
                ['Wickets', String(displayWickets)],
                ['Conceded', String(displayConceded)],
                ['Average', summary.bowlingAvg !== null ? summary.bowlingAvg.toFixed(2) : '—'],
                ['Economy', displayEconomy],
                ['Strike rate', summary.bowlingSR !== null ? summary.bowlingSR.toFixed(1) : '—'],
                ['Best', summary.bestBowling ?? '—'],
              ])}
            </Card>
            <Body muted>
              {summary.matches} matches in this selection · Identical match IDs count once.
            </Body>
          </View>
        ))}

      {tab === 'Charts' &&
        (summary.matches === 0 ? (
          <Empty title="No chart data yet" detail="Play or record matches to unlock form, progression, and economy charts." />
        ) : (
          <CareerCharts key={[team,source,range,summary.matches].join('|')} summary={summary} />
        ))}

    </Screen>
  );
}
