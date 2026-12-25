import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { oversText, runRate } from '../../../shared/scoring-engine/index';
import {
  deliveryCommentary,
  derivePartnerships,
  formatRelativeUpdate,
  type NativeSpectatorSnapshot,
} from '../../../shared/cricket/spectator';
import { ScoreSummary, ScorecardDetails } from './MatchBoard';
import { MatchAnalytics, MatchTabs, type MatchTab } from './MatchInsights';
import { useVictory, VictoryDialog } from './Victory';
import { Action, Back, Body, Card, Empty, Heading, IconButton, Screen, s } from './ui';
import { useShareStudio } from '../lib/share-studio';
import { useTheme } from '../lib/theme';

type SpectatorTab = MatchTab | 'Summary' | 'Commentary' | 'Squads';

export type SyncStatus = 'live' | 'polling' | 'reconnecting' | 'ended';

export function SpectatorBoard({
  snap,
  syncStatus,
  lastUpdated,
  error,
  onRetry,
}: {
  snap: NativeSpectatorSnapshot;
  syncStatus: SyncStatus;
  lastUpdated?: string;
  error?: string;
  onRetry?: () => void;
}) {
  const { palette, isDark } = useTheme();
  const [tab, setTab] = useState<SpectatorTab>('Summary');
  const victory = useVictory(snap.matchId, snap.scorecard.phase);
  const studio = useShareStudio();

  const cfg = useMemo(
    () => ({
      id: snap.matchId,
      teams: [
        { id: '0', name: snap.teams[0].name, players: snap.teams[0].players },
        { id: '1', name: snap.teams[1].name, players: snap.teams[1].players },
      ] as [{ id: string; name: string; players: string[] }, { id: string; name: string; players: string[] }],
      overs: snap.overs,
      playersPerSide: Math.max(snap.teams[0].players.length, snap.teams[1].players.length, 11),
      battingFirst: 0 as const,
      ground: snap.ground,
      createdAt: '',
    }),
    [snap]
  );

  const active = snap.scorecard.innings.at(-1);
  const currentOverBalls = useMemo(() => {
    if (!active) return [];
    const legalInOver = active.balls % 6;
    const currentOverIdx = active.ended ? -1 : legalInOver === 0 && active.balls > 0 ? Math.floor(active.balls / 6) - 1 : Math.floor(active.balls / 6);
    if (active.history.length > 0 && currentOverIdx >= 0) {
      return active.history.filter((d) => d.over === currentOverIdx).map((d) => d.label);
    }
    return active.deliveries.slice(-6);
  }, [active]);

  const partnerships = useMemo(() => (active ? derivePartnerships(active) : []), [active]);
  const commentary = useMemo(() => {
    if (!active || active.history.length === 0) return [];
    return [...active.history].reverse();
  }, [active]);

  const share = () =>
    studio.open({
      config: cfg,
      state: snap.scorecard,
      origin: snap.source === 'tournament' ? 'tournament' : 'shared',
      verified: snap.verified,
    });

  const crr = active ? runRate(active.runs, active.balls) : '0.00';
  const chasing =
    snap.scorecard.target && snap.scorecard.innings.length === 2 && active && snap.scorecard.phase === 'scoring';
  const ballsLeft = chasing ? Math.max(0, snap.overs * 6 - active.balls) : 0;
  const runsNeeded = chasing ? Math.max(0, snap.scorecard.target! - active.runs) : 0;
  const rrr = chasing && ballsLeft > 0 ? runRate(runsNeeded, ballsLeft) : null;

  const statusMeta =
    syncStatus === 'live'
      ? { label: 'Live sync', icon: 'radio-outline' as const, color: isDark ? '#7CE0A3' : '#1E824C', bg: isDark ? '#1A3A28' : '#E7F6EC' }
      : syncStatus === 'polling'
        ? { label: 'Auto-refresh', icon: 'sync-outline' as const, color: palette.accent, bg: palette.accentSoft }
        : syncStatus === 'ended'
          ? { label: 'Access ended', icon: 'lock-closed-outline' as const, color: isDark ? '#F6A4B7' : '#A52343', bg: isDark ? '#3F1F2E' : '#FBE7EC' }
          : { label: 'Reconnecting', icon: 'cloud-offline-outline' as const, color: isDark ? '#F5C469' : '#B26A0E', bg: isDark ? '#3F3019' : '#FBF0D9' };

  const hasSquads = snap.teams[0].players.length > 0 || snap.teams[1].players.length > 0;
  const tabs: SpectatorTab[] = hasSquads
    ? ['Summary', 'Scorecard', 'Commentary', 'Squads', 'Analytics']
    : ['Summary', 'Scorecard', 'Commentary', 'Analytics'];

  return (
    <>
      <Screen compact>
        <Back
          title={cfg.teams[0].name + ' vs ' + cfg.teams[1].name}
          right={
            snap.scorecard.innings.length ? (
              <IconButton icon="share-social-outline" label="Share scorecard image" onPress={share} />
            ) : undefined
          }
        />

        {/* Connection status strip */}
        <View style={s.between}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 14,
              backgroundColor: statusMeta.bg,
            }}
          >
            <Ionicons name={statusMeta.icon} size={13} color={statusMeta.color} />
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: statusMeta.color }}>{statusMeta.label}</Text>
          </View>
          <Text style={{ fontSize: 11.5, color: palette.sub, fontWeight: '600' }}>
            Updated {formatRelativeUpdate(lastUpdated ?? snap.updatedAt)}
          </Text>
        </View>

        {!!error && (
          <Card style={{ borderColor: isDark ? '#8E3E52' : '#E28AA0', padding: 12 }}>
            <View style={s.between}>
              <Text style={{ flex: 1, fontSize: 12.5, fontWeight: '600', color: isDark ? '#F6A4B7' : '#A52343' }}>
                {error}
              </Text>
              {onRetry && (
                <Text
                  onPress={onRetry}
                  style={{ fontSize: 12.5, fontWeight: '800', color: palette.accent, paddingLeft: 10 }}
                >
                  Retry
                </Text>
              )}
            </View>
          </Card>
        )}

        <ScoreSummary
          match={{ config: cfg }}
          state={snap.scorecard}
          mode={snap.source === 'tournament' && snap.tournamentName ? snap.tournamentName : 'Viewer'}
          onCelebrate={snap.scorecard.phase === 'completed' ? victory.open : undefined}
        />

        {/* Rates & Chase Banner */}
        {active && (
          <Card style={{ padding: 12, gap: 6 }}>
            <View style={s.between}>
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.ink }}>CRR {crr}</Text>
              {rrr && (
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: palette.accent }}>RRR {rrr}</Text>
              )}
            </View>
            {chasing && (
              <Text style={{ fontSize: 12.5, color: palette.sub, fontWeight: '600' }}>
                Need {runsNeeded} runs from {ballsLeft} {ballsLeft === 1 ? 'ball' : 'balls'} (Target {snap.scorecard.target})
              </Text>
            )}
          </Card>
        )}

        <MatchTabs tabs={tabs as MatchTab[]} selected={tab as MatchTab} onChange={(next) => setTab(next as SpectatorTab)} />

        {tab === 'Summary' && (
          <View style={{ gap: 10 }}>
            {/* Current Over Balls */}
            {currentOverBalls.length > 0 && (
              <Card style={{ gap: 8 }}>
                <Heading>This over</Heading>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {currentOverBalls.map((d, idx) => {
                    const isWicket = d.includes('W') && !d.includes('Wd');
                    const isBoundary = d === '4' || d === '6';
                    return (
                      <View
                        key={idx}
                        style={{
                          minWidth: 32,
                          height: 32,
                          paddingHorizontal: 7,
                          borderRadius: 16,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isWicket
                            ? isDark
                              ? '#5A2233'
                              : '#F9D6DF'
                            : isBoundary
                              ? palette.accent
                              : palette.accentSoft,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '800',
                            color: isWicket
                              ? isDark
                                ? '#F6A4B7'
                                : '#A52343'
                              : isBoundary
                                ? 'white'
                                : palette.ink,
                          }}
                        >
                          {d}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </Card>
            )}

            {/* Current Crease */}
            {active && snap.scorecard.phase === 'scoring' && (
              <Card style={{ gap: 8 }}>
                <Heading>At the crease</Heading>
                {[active.striker, active.nonStriker]
                  .filter((n): n is string => !!n)
                  .map((name) => {
                    const b = active.batters.find((x) => x.name === name);
                    if (!b) return null;
                    const sr = b.balls ? ((b.runs * 100) / b.balls).toFixed(1) : '0.0';
                    return (
                      <View key={name} style={s.between}>
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: palette.ink }}>
                          {b.name}
                          {name === active.striker ? ' *' : ''}
                        </Text>
                        <Text style={{ fontSize: 13, fontWeight: '700', color: palette.sub }}>
                          {b.runs} ({b.balls}) · SR {sr}
                        </Text>
                      </View>
                    );
                  })}
                {active.bowler && (() => {
                  const bowl = active.bowlers.find((x) => x.name === active.bowler);
                  if (!bowl) return null;
                  return (
                    <View
                      style={{
                        borderTopWidth: 1,
                        borderTopColor: palette.divider,
                        paddingTop: 8,
                        marginTop: 2,
                        ...s.between,
                      }}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '700', color: palette.accent }}>
                        Bowler: {bowl.name}
                      </Text>
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: palette.sub }}>
                        {bowl.wickets}/{bowl.runs} ({oversText(bowl.balls)})
                      </Text>
                    </View>
                  );
                })()}
              </Card>
            )}

            {/* Partnerships */}
            {partnerships.length > 0 && (
              <Card style={{ gap: 8 }}>
                <Heading>Partnerships</Heading>
                {[...partnerships].reverse().slice(0, 5).map((p, i) => (
                  <View key={i} style={s.between}>
                    <Text style={{ flex: 1, fontSize: 13, color: palette.ink, fontWeight: p.current ? '800' : '600' }} numberOfLines={1}>
                      {p.batterA} & {p.batterB}
                      {p.current ? ' *' : ''}
                    </Text>
                    <Text style={{ fontSize: 12.5, fontWeight: '700', color: p.current ? palette.accent : palette.sub }}>
                      {p.runs} ({p.balls})
                    </Text>
                  </View>
                ))}
              </Card>
            )}

            {/* Recent Commentary preview */}
            {commentary.length > 0 && (
              <Card style={{ gap: 8 }}>
                <Heading>Recent commentary</Heading>
                {commentary.slice(0, 6).map((d) => (
                  <Text key={d.number} style={{ fontSize: 12.5, color: palette.ink, lineHeight: 18 }}>
                    {deliveryCommentary(d)}
                  </Text>
                ))}
              </Card>
            )}

            {/* Match Info */}
            <Card style={{ gap: 4 }}>
              <Heading>Match info</Heading>
              <Body muted>
                {snap.ground || 'Local ground'} · {snap.overs} overs
              </Body>
              {snap.round && <Body muted>Round: {snap.round}</Body>}
              {snap.verified && (
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: isDark ? '#7CE0A3' : '#1E824C' }}>
                  Verified result
                </Text>
              )}
              {snap.scorecard.result && (
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.accent }}>
                  {snap.scorecard.result}
                </Text>
              )}
            </Card>
          </View>
        )}

        {tab === 'Scorecard' && <ScorecardDetails state={snap.scorecard} config={cfg} />}

        {tab === 'Commentary' && (
          <View style={{ gap: 8 }}>
            {commentary.length === 0 ? (
              <Empty title="No commentary yet" detail="Ball-by-ball updates appear once deliveries are recorded." />
            ) : (
              <Card style={{ gap: 10 }}>
                {commentary.slice(0, 60).map((d) => (
                  <View
                    key={d.number}
                    style={{
                      borderBottomWidth: 1,
                      borderBottomColor: palette.divider,
                      paddingBottom: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 13,
                        color: d.dismissal ? (isDark ? '#F6A4B7' : '#A52343') : palette.ink,
                        fontWeight: d.dismissal || d.batRuns >= 4 ? '700' : '500',
                        lineHeight: 19,
                      }}
                    >
                      {deliveryCommentary(d)}
                    </Text>
                    <Text style={{ fontSize: 11, color: palette.sub, marginTop: 2 }}>
                      Score: {d.totalAfter}/{d.wicketsAfter} ({oversText(d.ballsAfter)})
                    </Text>
                  </View>
                ))}
              </Card>
            )}
          </View>
        )}

        {tab === 'Squads' && (
          <View style={{ gap: 10 }}>
            {snap.teams.map((team, idx) => (
              <Card key={idx} style={{ gap: 8 }}>
                <Heading>{team.name}</Heading>
                {team.players.length === 0 ? (
                  <Body muted>Lineup not shared.</Body>
                ) : (
                  <View style={{ gap: 4 }}>
                    {team.players.map((p, i) => (
                      <Text key={`${p}-${i}`} style={{ fontSize: 13.5, color: palette.ink }}>
                        {i + 1}. {p}
                      </Text>
                    ))}
                  </View>
                )}
              </Card>
            ))}
          </View>
        )}

        {tab === 'Analytics' && <MatchAnalytics state={snap.scorecard} config={cfg} />}

        {!!snap.scorecard.innings.length && (
          <Action label="Share scorecard image" icon="share-social-outline" onPress={share} secondary />
        )}
      </Screen>

      <VictoryDialog
        config={cfg}
        state={snap.scorecard}
        visible={victory.visible}
        onClose={() => {
          victory.close();
          setTab('Scorecard');
        }}
        onShare={share}
      />
    </>
  );
}
