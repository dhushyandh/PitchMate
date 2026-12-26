import { registrationSquad } from '../../lib/registration-squad';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { formatLabel } from '../../../../shared/tournament/index';
import type { PublicTournament } from '../../../../shared/live-tournament/types';
import { Action, Back, Body, Card, Chip, Empty, ErrorBanner, Heading, Screen, s } from '../../components/ui';
import { useCapabilities } from '../../lib/capabilities';
import { api, useCloud } from '../../lib/cloud';
import { useClubTeams } from '../../lib/cricket';
import type { ClubTeamDetail } from '../../../../shared/cricket/types';
import { livePath, useLiveResource } from '../../lib/live-tournament';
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

  return <DetailBody key={session.user.id + ":" + id} id={id} token={session.access_token} />;
}

function DetailBody({ id, token }: { id: string; token: string }) {
  const { palette } = useTheme();
  const { apply } = useLocalSearchParams<{apply?:string}>();
  const [entering, setEntering] = useState(apply==='1');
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
    if (d.teamNames) return d.teamNames;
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
          {d.squadCount} {d.phase === 'registration' ? 'approved ' : ''}{d.squadCount === 1 ? 'team' : 'teams'} · {d.overs} overs
          {d.total > 0 ? ` · ${d.completed}/${d.total} matches resolved` : ''}
        </Body>
        {d.champion && (
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.green }}>
            🏆 Champion: {d.champion}
          </Text>
        )}
      </Card>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {TABS.map((t) => (
          <Chip key={t} label={t} selected={tab === t} onPress={() => { setTab(t); if (t === 'Teams') void detail.refresh(); }} />
        ))}
      </ScrollView>

      {tab === 'Overview' && (
        <View style={{ gap: 10 }}>
          {d.phase==='registration' && <Card style={{gap:10}}>
            <Heading>Team registration</Heading>
            {d.registration?.state==='upcoming' ? <Body>Opens {d.registration.regStartDate} · {d.registration.timeZone || 'UTC'}</Body> :
             d.registration?.state==='closed' ? <Body>Applications have closed.</Body> :
             <Body muted>{d.registration?.registrationDeadline?'Apply by '+new Date(d.registration.registrationDeadline).toLocaleString():'Open until the organizer closes registration'}</Body>}
            <Body muted>Register your full team for approval. You need {d.registration?.squadSize===11?'11':'11–'+(d.registration?.squadSize??15)} players, including a captain and wicketkeeper. Both are placed in the starting XI automatically.</Body>
            {!!d.registration?.eligibility&&<Body>{d.registration.eligibility}</Body>}
            {!!d.registration?.instructions&&<Body>{d.registration.instructions}</Body>}
            <Action label={entering?'Hide registration':d.registration&&d.registration.state!=='open'?'View my entries':'Register team'} onPress={()=>setEntering(!entering)}/>
            {entering&&<Entry token={token} id={id} cap={d.registration?.squadSize??15} accepting={!d.registration||d.registration.state==='open'}/>}
          </Card>}
          {liveCount > 0 && (
            <Action
              label={`Watch ${liveCount} live ${liveCount === 1 ? 'match' : 'matches'}`}
              icon="radio-outline"
              onPress={() => router.push({ pathname: '/live-matches', params: { tournamentId: id, name: d.name } })}
            />
          )}
          {d.phase !== 'registration' && <Card style={{ gap: 6 }}>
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
          </Card>}
          <Card style={{ gap: 12, padding: 14 }}>
            <View style={s.between}>
              <Heading>Tournament setup</Heading>
              <Text style={{ fontSize: 11, fontWeight: '700', color: palette.accent }}>Details</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([
                ['trophy-outline', 'Format', formatLabel(d.format)],
                ['timer-outline', 'Overs', `${d.overs} per innings`],
                ['people-outline', 'Squad size', `11–${d.registration?.squadSize ?? 15} players`],
                ['shield-checkmark-outline', 'Teams', `${d.squadCount} teams`],
              ] as const).map(([icon, label, value]) => (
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
              {(() => {
                const dates = d.fixtures.map((f) => f.date).filter((x): x is string => !!x).sort();
                const startDate = dates[0];
                const endDate = dates.length > 1 ? dates[dates.length - 1] : undefined;
                return (
                  <>
                    {!!startDate && (
                      <View style={{ gap: 2 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>Start date</Text>
                        <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>{startDate}</Text>
                      </View>
                    )}
                    {!!endDate && (
                      <View style={{ gap: 2 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>End date</Text>
                        <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>{endDate}</Text>
                      </View>
                    )}
                  </>
                );
              })()}
              {!!d.registration?.regStartDate && (
                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>Registration opens</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>{d.registration.regStartDate}</Text>
                </View>
              )}
              {!!d.registration?.registrationDeadline && (
                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>Registration closes</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>
                    {new Date(d.registration.registrationDeadline).toLocaleDateString()}
                  </Text>
                </View>
              )}
              {!!d.registration?.timeZone && (
                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>Time zone</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>{d.registration.timeZone}</Text>
                </View>
              )}
              {!!d.registration?.eligibility && (
                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>Eligibility</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>{d.registration.eligibility}</Text>
                </View>
              )}
              {!!d.registration?.instructions && (
                <View style={{ gap: 2 }}>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>Instructions</Text>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>{d.registration.instructions}</Text>
                </View>
              )}
              <View style={{ gap: 2 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: palette.sub }}>Points system</Text>
                <Text style={{ fontSize: 13, fontWeight: '600', color: palette.ink }}>
                  Win 2 · Tie / NR 1 · Loss 0 · Ranked by NRR
                </Text>
              </View>
            </View>
          </Card>
        </View>
      )}

      {tab === 'Teams' && (
        <Card style={{ gap: 8 }}>
          <Heading>{d.phase==='registration'?'Approved teams':'Teams'} ({d.squadCount})</Heading>
          {teamNames.length === 0 ? (
            <Body muted>{d.squadCount ? 'Team names are currently unavailable.' : 'Teams appear here as soon as they are approved.'}</Body>
          ) : (
            teamNames.map((t) => (
              <View key={t} style={{ ...s.row, borderBottomWidth: 1, borderBottomColor: palette.divider, paddingVertical: 6 }}>
                <Ionicons name="shield-outline" size={18} color={palette.accent} />
                <Text style={{ flex:1, fontSize: 14, fontWeight: '700', color: palette.ink }}>{t}</Text>
                {d.phase==='registration' && <Ionicons name="checkmark-circle" size={18} color={palette.green} />}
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

function Entry({ token, id, cap, accepting }: { token: string; id: string; cap:number; accepting:boolean }) {
  const { palette, isDark } = useTheme();
  const clubs = useClubTeams();
  const owned = clubs.teams.filter((t) => t.isOwner);
  const entries = useLiveResource<
    { teamId: string; team: string; status: string; reason?: string; snapshotVersion?: number; playerCount?: number }[]
  >(livePath(id) + '/applications', token);
  const submitting = useRef(false);
  const [fixTeam, setFixTeam] = useState<string>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);


  const badgeColors = (status: string) => {
    if (status === 'approved') return { bg: isDark ? '#1A3A28' : '#E7F6EC', fg: isDark ? '#7CE0A3' : '#1E824C' };
    if (status === 'rejected' || status === 'disqualified') return { bg: isDark ? '#3F1F2E' : '#FBE7EC', fg: isDark ? '#F6A4B7' : '#A52343' };
    if (status === 'changes-requested' || status === 'waitlisted') return { bg: isDark ? '#3F3019' : '#FBF0D9', fg: isDark ? '#F5C469' : '#B26A0E' };
    return { bg: palette.accentSoft, fg: palette.accent };
  };

  async function act(teamId?: string, withdrawTeamId?: string) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    setFixTeam(undefined);
    try {
      if (withdrawTeamId) {
        await api(livePath(id) + '/applications/withdraw', { token, method: 'POST', body: { team: withdrawTeamId } });
      } else if (teamId && accepting) {
        const team = await api<ClubTeamDetail>('/cricket/teams/' + encodeURIComponent(teamId), { token });
        if (team.id !== teamId) throw new Error('Team changed. Refresh and try again.');
        let players: string[];
        try { players = registrationSquad(team, cap); }
        catch (e) { setFixTeam(teamId); throw e; }
        await api(livePath(id) + '/apply', { token, method: 'POST', body: { team: teamId, players } });
      }
      await entries.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      {(entries.loading || clubs.loading || busy) && <ActivityIndicator color={palette.accent}/>}
      {entries.value?.map((x) => {
        const col = badgeColors(x.status);
        const canWithdraw = ['pending', 'changes-requested', 'waitlisted'].includes(x.status);
        const canEdit = accepting && ['changes-requested', 'rejected', 'withdrawn'].includes(x.status);
        return (
          <Card key={x.teamId || x.team} style={{ gap: 6, padding: 12 }}>
            <View style={s.between}>
              <Text style={{ fontSize: 13.5, fontWeight: '800', color: palette.ink }}>{x.team}</Text>
              <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: col.bg }}>
                <Text style={{ fontSize: 10.5, fontWeight: '800', color: col.fg }}>
                  {x.status.replace('-', ' ').toUpperCase()}{x.snapshotVersion ? ` · v${x.snapshotVersion}` : ''}
                </Text>
              </View>
            </View>
            {!!x.reason && <Body muted>{x.reason}</Body>}
            <View style={s.row}>
              {canEdit && (
                <View style={{ flex: 1 }}>
                  <Action secondary label="Resubmit team" disabled={busy} onPress={() => void act(x.teamId)} />
                </View>
              )}
              {canWithdraw && (
                <View style={{ flex: 1 }}>
                  <Action secondary label="Withdraw" disabled={busy} onPress={() => void act(undefined, x.teamId)} />
                </View>
              )}
            </View>
          </Card>
        );
      })}
      {!accepting && !entries.loading && !entries.value?.length && <Body muted>No entries for this account.</Body>}
      {accepting && !clubs.loading && !owned.length && <><Body>Only registered team owners can apply. Create a team or ask your team owner to submit the squad.</Body><Action secondary label="Create registered team" onPress={()=>router.push('/club-team')}/></>}
      {accepting && entries.value && owned.filter(t=>!entries.value?.some(x=>x.teamId===t.id)).map(t => (
        <Action secondary key={t.id} label={'Register ' + t.name} disabled={busy} onPress={() => void act(t.id)} />
      ))}
      {!!(error || clubs.error || entries.error) && (
        <ErrorBanner message={error || clubs.error || entries.error} />
      )}
      {fixTeam && (
        <Action secondary label="Manage team" onPress={()=>router.push({pathname:'/club-team',params:{id:fixTeam}})} />
      )}
    </View>
  );
}
