import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { formatLabel } from '../../../../shared/tournament/index';
import type { PublicTournament } from '../../../../shared/live-tournament/types';
import { Action, Back, Body, Card, Chip, Empty, ErrorBanner, Heading, Screen, s } from '../../components/ui';
import { useCapabilities } from '../../lib/capabilities';
import { api, useCloud } from '../../lib/cloud';
import { useLiveResource } from '../../lib/live-tournament';
import { useTheme } from '../../lib/theme';

type PublicTab = 'Overview' | 'Teams' | 'Matches' | 'Standings' | 'Stats' | 'Updates' | 'Awards';
const TABS: PublicTab[] = ['Overview', 'Teams', 'Matches', 'Standings', 'Stats', 'Updates', 'Awards'];

type AnnouncementsResp = {
  announcements: { id: string; title: string; body: string; created_at: string }[];
};
type AwardsResp = {
  awards: { id: string; title: string; player_name: string; team_name: string; value_label: string }[];
};

export default function PublicTournamentDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session, loading } = useCloud();
  const { can } = useCapabilities();

  if (loading) {
    return (
      <Screen>
        <Back title="Tournament" />
        <View style={{ paddingVertical: 48, alignItems: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      </Screen>
    );
  }

  if (!id) {
    return (
      <Screen>
        <Back title="Tournament" />
        <Body muted>Tournament ID missing.</Body>
      </Screen>
    );
  }

  if (!can('tournament_discovery') || !session) {
    return (
      <Screen>
        <Back title="Tournament" />
        <Card style={{ gap: 10 }}>
          <Heading>Sign in to view</Heading>
          <Body muted>Public tournaments are available inside PitchMate for signed-in users.</Body>
          <Action label="Sign in from Profile" onPress={() => router.push('/(tabs)/profile')} />
        </Card>
      </Screen>
    );
  }

  return <DetailBody key={id} id={id} token={session.access_token} />;
}

function DetailBody({ id, token }: { id: string; token: string }) {
  const { palette } = useTheme();
  const [tab, setTab] = useState<PublicTab>('Overview');
  const [followBusy, setFollowBusy] = useState(false);
  const lock = useRef(false);

  const detail = useLiveResource<PublicTournament>('/public/tournaments/' + encodeURIComponent(id), token, 15000);
  const follows = useLiveResource<{ tournamentIds: string[] }>('/tournaments/following', token, 60000);
  const updates = useLiveResource<AnnouncementsResp>('/tournaments/' + encodeURIComponent(id) + '/announcements', token, 60000);
  const awards = useLiveResource<AwardsResp>('/tournaments/' + encodeURIComponent(id) + '/awards', token, 60000);

  const d = detail.value;
  const following = follows.value?.tournamentIds.includes(id) ?? false;

  const teamNames = useMemo(() => {
    if (!d) return [];
    const set = new Set<string>();
    for (const row of d.table) set.add(row.teamName);
    for (const f of d.fixtures) {
      if (f.teams[0]) set.add(f.teams[0]);
      if (f.teams[1]) set.add(f.teams[1]);
    }
    return [...set];
  }, [d]);

  async function toggleFollow() {
    if (lock.current) return;
    lock.current = true;
    setFollowBusy(true);
    try {
      await api('/tournaments/' + encodeURIComponent(id) + '/follow', {
        method: following ? 'DELETE' : 'POST',
        token,
      });
      if (follows.value) {
        follows.apply({
          tournamentIds: [
            ...follows.value.tournamentIds.filter((x) => x !== id),
            ...(following ? [] : [id]),
          ],
        });
      }
    } catch {
      // Non-fatal; next refresh reconciles.
    } finally {
      lock.current = false;
      setFollowBusy(false);
    }
  }

  if (!d) {
    return (
      <Screen>
        <Back title="Tournament" />
        {detail.error ? (
          <ErrorBanner title="Could not load tournament" message={detail.error} onRetry={() => void detail.refresh()} />
        ) : (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={palette.accent} />
          </View>
        )}
      </Screen>
    );
  }

  const liveCount = d.fixtures.filter((f) => f.status === 'live').length;

  return (
    <Screen compact>
      <Back
        title={d.name}
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={following ? 'Unfollow tournament' : 'Follow tournament'}
            disabled={followBusy}
            onPress={() => void toggleFollow()}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 16,
              backgroundColor: following ? palette.accentSoft : palette.accent,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '800', color: following ? palette.accent : '#FFFFFF' }}>
              {following ? 'Following' : 'Follow'}
            </Text>
          </Pressable>
        }
      />

      <Card style={{ gap: 6 }}>
        <Text style={{ fontSize: 11, fontWeight: '800', color: palette.accent, letterSpacing: 0.6 }}>
          {(d.phase ?? 'LIVE').toUpperCase()} · {formatLabel(d.format)}
        </Text>
        <Heading>{d.name}</Heading>
        <Body muted>
          {d.squadCount} teams · {d.overs} overs · {d.completed}/{d.total} matches resolved
        </Body>
        {d.champion && (
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.green }}>
            🏆 Champion: {d.champion}
          </Text>
        )}
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {TABS.map((t) => (
          <Chip key={t} label={t} selected={tab === t} onPress={() => setTab(t)} />
        ))}
      </ScrollView>

      {tab === 'Overview' && (
        <View style={{ gap: 10 }}>
          {liveCount > 0 && (
            <Action
              label={`Watch ${liveCount} live ${liveCount === 1 ? 'match' : 'matches'}`}
              icon="radio-outline"
              onPress={() => router.push({ pathname: '/live-matches', params: { tournamentId: id, name: d.name } })}
            />
          )}
          <Card style={{ gap: 6 }}>
            <Heading>Progress</Heading>
            <View style={{ height: 8, backgroundColor: palette.chipBg, borderRadius: 6, overflow: 'hidden' }}>
              <View
                style={{
                  height: 8,
                  width: `${Math.round((d.completed / Math.max(1, d.total)) * 100)}%`,
                  backgroundColor: palette.accent,
                }}
              />
            </View>
            <Body muted>
              {d.completed} of {d.total} fixtures completed
            </Body>
          </Card>
        </View>
      )}

      {tab === 'Teams' && (
        <Card style={{ gap: 8 }}>
          <Heading>Teams ({teamNames.length})</Heading>
          {teamNames.length === 0 ? (
            <Body muted>Teams will appear once registration closes.</Body>
          ) : (
            teamNames.map((t) => (
              <View key={t} style={{ ...s.row, borderBottomWidth: 1, borderBottomColor: palette.divider, paddingVertical: 6 }}>
                <Ionicons name="shield-outline" size={18} color={palette.accent} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: palette.ink }}>{t}</Text>
              </View>
            ))
          )}
        </Card>
      )}

      {tab === 'Matches' && (
        <View style={{ gap: 9 }}>
          {d.fixtures.length === 0 ? (
            <Empty title="No fixtures yet" detail="Fixtures appear once the organizer publishes the schedule." />
          ) : (
            d.fixtures.map((f) => {
              const watchable = f.status === 'live' || f.status === 'completed';
              return (
                <Pressable
                  key={f.key}
                  disabled={!watchable}
                  onPress={() =>
                    router.push({ pathname: '/live-match', params: { tournamentId: id, fixtureKey: f.key } })
                  }
                >
                  <Card style={{ gap: 5 }}>
                    <View style={s.between}>
                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: palette.accent }}>
                        {f.round} · {f.status.toUpperCase()}
                      </Text>
                      {watchable && <Ionicons name="chevron-forward" size={16} color={palette.accent} />}
                    </View>
                    <Text style={{ fontSize: 14.5, fontWeight: '800', color: palette.ink }}>
                      {f.teams[0]} vs {f.teams[1]}
                    </Text>
                    {f.result ? (
                      <Body muted>{f.result}</Body>
                    ) : (
                      <Body muted>{[f.date, f.time, f.ground].filter(Boolean).join(' · ') || 'Schedule pending'}</Body>
                    )}
                  </Card>
                </Pressable>
              );
            })
          )}
        </View>
      )}

      {tab === 'Standings' && (
        <Card style={{ gap: 8 }}>
          <Heading>Points table</Heading>
          {d.table.length === 0 ? (
            <Body muted>Standings appear once league matches are scored.</Body>
          ) : (
            <>
              <View style={s.between}>
                <Text style={{ flex: 1, fontSize: 11, fontWeight: '800', color: palette.sub }}>TEAM</Text>
                <Text style={{ width: 28, textAlign: 'right', fontSize: 11, fontWeight: '800', color: palette.sub }}>P</Text>
                <Text style={{ width: 28, textAlign: 'right', fontSize: 11, fontWeight: '800', color: palette.sub }}>W</Text>
                <Text style={{ width: 28, textAlign: 'right', fontSize: 11, fontWeight: '800', color: palette.sub }}>L</Text>
                <Text style={{ width: 34, textAlign: 'right', fontSize: 11, fontWeight: '800', color: palette.sub }}>PTS</Text>
                <Text style={{ width: 52, textAlign: 'right', fontSize: 11, fontWeight: '800', color: palette.sub }}>NRR</Text>
              </View>
              {d.table.map((row, idx) => (
                <View key={row.teamName} style={{ ...s.between, borderTopWidth: 1, borderTopColor: palette.divider, paddingTop: 7 }}>
                  <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: palette.ink }} numberOfLines={1}>
                    {idx + 1}. {row.teamName}
                  </Text>
                  <Text style={{ width: 28, textAlign: 'right', fontSize: 12.5, color: palette.ink }}>{row.played}</Text>
                  <Text style={{ width: 28, textAlign: 'right', fontSize: 12.5, color: palette.ink }}>{row.wins}</Text>
                  <Text style={{ width: 28, textAlign: 'right', fontSize: 12.5, color: palette.ink }}>{row.losses}</Text>
                  <Text style={{ width: 34, textAlign: 'right', fontSize: 12.5, fontWeight: '800', color: palette.accent }}>{row.points}</Text>
                  <Text style={{ width: 52, textAlign: 'right', fontSize: 12, color: palette.sub }}>{row.nrr === null ? '—' : row.nrr.toFixed(2)}</Text>
                </View>
              ))}
            </>
          )}
        </Card>
      )}

      {tab === 'Stats' && (
        <View style={{ gap: 10 }}>
          <Card style={{ gap: 7 }}>
            <Heading>Top run scorers</Heading>
            {[...d.leaders]
              .sort((a, b) => b.runs - a.runs)
              .slice(0, 5)
              .map((p, i) => (
                <View key={`${p.name}-${p.team}-${i}`} style={s.between}>
                  <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: palette.ink }} numberOfLines={1}>
                    {i + 1}. {p.name} · {p.team}
                  </Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: palette.accent }}>{p.runs}</Text>
                </View>
              ))}
            {d.leaders.length === 0 && <Body muted>No batting stats recorded yet.</Body>}
          </Card>
          <Card style={{ gap: 7 }}>
            <Heading>Top wicket takers</Heading>
            {[...d.leaders]
              .sort((a, b) => b.wickets - a.wickets)
              .slice(0, 5)
              .map((p, i) => (
                <View key={`w-${p.name}-${p.team}-${i}`} style={s.between}>
                  <Text style={{ flex: 1, fontSize: 13, fontWeight: '700', color: palette.ink }} numberOfLines={1}>
                    {i + 1}. {p.name} · {p.team}
                  </Text>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: palette.accent }}>{p.wickets}</Text>
                </View>
              ))}
            {d.leaders.length === 0 && <Body muted>No bowling stats recorded yet.</Body>}
          </Card>
        </View>
      )}

      {tab === 'Updates' && (
        <View style={{ gap: 8 }}>
          {!updates.value?.announcements?.length ? (
            <Empty title="No announcements yet" detail="Organizer updates will appear here." />
          ) : (
            updates.value.announcements.map((a) => (
              <Card key={a.id} style={{ gap: 4 }}>
                <Heading>{a.title}</Heading>
                <Body>{a.body}</Body>
                <Body muted>{new Date(a.created_at).toLocaleString()}</Body>
              </Card>
            ))
          )}
        </View>
      )}

      {tab === 'Awards' && (
        <View style={{ gap: 8 }}>
          {!awards.value?.awards?.length ? (
            <Empty title="No awards confirmed yet" detail="Tournament awards appear once finalized." />
          ) : (
            awards.value.awards.map((a) => (
              <Card key={a.id} style={{ gap: 3 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '800', color: palette.accent }}>{a.title.toUpperCase()}</Text>
                <Heading>{a.player_name}</Heading>
                <Body muted>
                  {a.team_name} · {a.value_label}
                </Body>
              </Card>
            ))
          )}
        </View>
      )}
    </Screen>
  );
}
