import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Action, Back, Body, Card, Chip, Empty, ErrorBanner, Heading, Screen, s } from '../../components/ui';
import { useCapabilities } from '../../lib/capabilities';
import { api, useCloud } from '../../lib/cloud';
import { useClubTeams } from '../../lib/cricket';
import { livePath, useLiveResource } from '../../lib/live-tournament';
import { formatLabel } from '../../../../shared/tournament/index';
import type { Listing, LiveListItem } from '../../../../shared/live-tournament/types';
import type { ClubTeamDetail } from '../../../../shared/cricket/types';
import { useTheme } from '../../lib/theme';

type HubTab = 'Discover' | 'Following' | 'My tournaments' | 'Registrations';
type StatusFilter = 'All' | 'Open entry' | 'Upcoming' | 'Live' | 'Completed';
type FormatFilter = 'All' | 'League' | 'Knockout';
type OversFilter = 'All' | '≤10' | '11–20' | '20+';

export default function Discover() {
  const [offset, setOffset] = useState(0);
  const { session, loading } = useCloud();
  const { can } = useCapabilities();

  if (loading) {
    return (
      <Screen>
        <Back title="Tournaments" />
        <View style={{ paddingVertical: 48, alignItems: 'center' }}>
          <ActivityIndicator size="large" />
        </View>
      </Screen>
    );
  }

  if (!can('tournament_discovery') || !session) {
    return (
      <Screen>
        <Back title="Discover tournaments" />
        <Card style={{ gap: 10 }}>
          <Heading>Sign in to discover</Heading>
          <Body muted>Tournament discovery, following, and online registrations are available for Google-authenticated users.</Body>
          <Action label="Sign in from Profile" onPress={() => router.push('/(tabs)/profile')} />
        </Card>
      </Screen>
    );
  }

  return <Page key={offset + ':' + session.user.id} token={session.access_token} offset={offset} move={setOffset} />;
}

function Page({ offset, move, token }: { offset: number; move: (n: number) => void; token: string }) {
  const { palette } = useTheme();
  const [hubTab, setHubTab] = useState<HubTab>('Discover');
  const list = useLiveResource<Listing[]>('/public/tournaments?offset=' + offset, token, 20000);
  const follows = useLiveResource<{ tournamentIds: string[] }>('/tournaments/following', token, 60000);
  const mine = useLiveResource<LiveListItem[]>('/live-tournaments?offset=0', token, 30000);
  const [picked, pick] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('All');
  const [oversFilter, setOversFilter] = useState<OversFilter>('All');
  const followLock = useRef(false);

  const followedIds = useMemo(() => follows.value?.tournamentIds ?? [], [follows.value]);

  async function toggleFollow(id: string) {
    if (followLock.current) return;
    followLock.current = true;
    const isFollowing = followedIds.includes(id);
    try {
      await api('/tournaments/' + encodeURIComponent(id) + '/follow', {
        method: isFollowing ? 'DELETE' : 'POST',
        token,
      });
      if (follows.value) {
        follows.apply({
          tournamentIds: [...followedIds.filter((x) => x !== id), ...(isFollowing ? [] : [id])],
        });
      }
    } catch {
      // Next poll reconciles.
    } finally {
      followLock.current = false;
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list.value ?? []).filter((t) => {
      if (hubTab === 'Following' && !followedIds.includes(t.id)) return false;
      const p = t.phase.toLowerCase();
      if (statusFilter === 'Open entry' && p !== 'registration') return false;
      if (statusFilter === 'Upcoming' && !['registration', 'scheduled', 'draft'].includes(p)) return false;
      if (statusFilter === 'Live' && !['live', 'published'].includes(p)) return false;
      if (statusFilter === 'Completed' && p !== 'completed') return false;
      if (formatFilter === 'Knockout' && t.format !== 'knockout' && t.format !== 'group-knockout') return false;
      if (formatFilter === 'League' && (t.format === 'knockout' || t.format === 'group-knockout')) return false;
      if (oversFilter === '≤10' && t.overs > 10) return false;
      if (oversFilter === '11–20' && (t.overs <= 10 || t.overs > 20)) return false;
      if (oversFilter === '20+' && t.overs <= 20) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.ground.toLowerCase().includes(q) ||
        formatLabel(t.format).toLowerCase().includes(q)
      );
    });
  }, [list.value, hubTab, followedIds, query, statusFilter, formatFilter, oversFilter]);

  return (
    <Screen>
      <Back title="Tournament hub" />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {(['Discover', 'Following', 'My tournaments', 'Registrations'] as const).map((t) => (
          <Chip key={t} label={t} selected={hubTab === t} onPress={() => setHubTab(t)} />
        ))}
      </ScrollView>

      {hubTab === 'My tournaments' ? (
        <View style={{ gap: 10 }}>
          {(mine.value ?? []).map((t) => (
            <Pressable
              key={t.id}
              onPress={() => router.push({ pathname: '/tournaments/online', params: { id: t.id } })}
            >
              <Card style={{ gap: 4 }}>
                <View style={s.between}>
                  <Heading>{t.name}</Heading>
                  <Ionicons name="chevron-forward" size={18} color={palette.sub} />
                </View>
                <Body muted>
                  {formatLabel(t.format)} · {t.squadCount} squads · {t.role === 'owner' ? 'Organizer' : 'Scorer'}
                </Body>
              </Card>
            </Pressable>
          ))}
          {!mine.loading && !(mine.value?.length) && (
            <Empty title="No online tournaments" detail="Create and publish a tournament to manage it here." />
          )}
        </View>
      ) : hubTab === 'Registrations' ? (
        <View style={{ gap: 10 }}>
          {(list.value ?? []).filter((t) => t.phase.toLowerCase() === 'registration').map((t) => (
            <Card key={t.id} style={{ gap: 8 }}>
              <Heading>{t.name}</Heading>
              <Body muted>{formatLabel(t.format)} · {t.overs} overs · {t.ground || 'Venue TBC'}</Body>
              <Action
                label={picked === t.id ? 'Close entry' : 'Check / submit team entry'}
                onPress={() => pick(picked === t.id ? '' : t.id)}
              />
              {picked === t.id && <Entry token={token} id={t.id} />}
            </Card>
          ))}
          {!(list.value ?? []).some((t) => t.phase.toLowerCase() === 'registration') && (
            <Empty title="No open registrations" detail="Open competitions appear here when accepting applications." />
          )}
        </View>
      ) : (
        <>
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
              placeholder="Search name, location, or format…"
              placeholderTextColor={palette.placeholder}
              style={{ flex: 1, color: palette.ink, fontSize: 14.5, paddingVertical: 8 }}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={palette.sub} />
              </Pressable>
            )}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {(['All', 'Open entry', 'Upcoming', 'Live', 'Completed'] as const).map((f) => (
              <Chip key={f} label={f} selected={statusFilter === f} onPress={() => setStatusFilter(f)} />
            ))}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {(['All', 'League', 'Knockout'] as const).map((f) => (
              <Chip key={f} label={f} selected={formatFilter === f} onPress={() => setFormatFilter(f)} />
            ))}
            {(['≤10', '11–20', '20+'] as const).map((f) => (
              <Chip key={f} label={f + ' ov'} selected={oversFilter === f} onPress={() => setOversFilter(oversFilter === f ? 'All' : f)} />
            ))}
          </ScrollView>

          {list.error ? (
            <ErrorBanner
              title="Could not load tournaments"
              message={list.error}
              onRetry={() => void list.refresh()}
              retryLabel="Retry"
            />
          ) : null}
          {list.loading && (
            <View style={{ paddingVertical: 48, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="large" color={palette.accent} />
            </View>
          )}
          {!list.loading && filtered.length === 0 && (
            <Empty
              title={hubTab === 'Following' ? 'No followed tournaments' : 'No matching tournaments'}
              detail={
                hubTab === 'Following'
                  ? 'Tap Follow on any tournament to track it across devices.'
                  : 'Adjust your search or filters to see more competitions.'
              }
            />
          )}
          {filtered.map((t) => {
            const isFollowing = followedIds.includes(t.id);
            return (
              <Card key={t.id} style={{ gap: 10 }}>
                <View style={s.between}>
                  <Body muted>
                    {t.phase.toUpperCase()} · {t.count} teams
                  </Body>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void toggleFollow(t.id)}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 12,
                      backgroundColor: isFollowing ? palette.accentSoft : palette.chipBg,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: palette.accent }}>
                      {isFollowing ? 'Following' : 'Follow'}
                    </Text>
                  </Pressable>
                </View>
                <Heading>{t.name}</Heading>
                <Body>
                  {formatLabel(t.format)} · {t.overs} overs{t.ground ? ' · ' + t.ground : ''}
                </Body>
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Action
                      label="Open details"
                      onPress={() => router.push({ pathname: '/tournaments/public', params: { id: t.id } })}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Action
                      secondary
                      label="Watch live"
                      onPress={() => router.push({ pathname: '/live-matches', params: { tournamentId: t.id, name: t.name } })}
                    />
                  </View>
                </View>
                {t.phase === 'registration' && (
                  <Action
                    secondary
                    label={picked === t.id ? 'Close entry' : 'Register team / check entry'}
                    onPress={() => pick(picked === t.id ? '' : t.id)}
                  />
                )}
                {picked === t.id && t.phase === 'registration' && <Entry token={token} id={t.id} />}
              </Card>
            );
          })}
          {offset > 0 && <Action secondary label="Previous page" onPress={() => move(offset - 25)} />}
          {list.value?.length === 25 && <Action secondary label="More tournaments" onPress={() => move(offset + 25)} />}
        </>
      )}
    </Screen>
  );
}

function Entry({ token, id }: { token: string; id: string }) {
  const clubs = useClubTeams(),
    owned = clubs.teams.filter((t) => t.isOwner);
  const entries = useLiveResource<{ team: string; status: string; reason?: string }[]>(
    livePath(id) + '/applications',
    token
  );
  const [team, setTeam] = useState<ClubTeamDetail>(),
    [ids, select] = useState<string[]>([]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);

  async function act(teamId?: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (teamId) {
        const next = await api<ClubTeamDetail>('/cricket/teams/' + encodeURIComponent(teamId), { token });
        setTeam(next);
        select([]);
      } else {
        await api(livePath(id) + '/apply', { token, method: 'POST', body: { team: team?.id, players: ids } });
        setTeam(undefined);
        await entries.refresh();
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      {entries.value?.map((x, i) => (
        <Body key={i}>
          {x.team} · {x.status} {x.reason}
        </Body>
      ))}
      {!clubs.loading && !owned.length && <Body>Create or manage a registered team from Teams first.</Body>}
      {owned.map((t) => (
        <Action secondary key={t.id} label={t.name} disabled={busy} onPress={() => void act(t.id)} />
      ))}
      {team && (
        <>
          <Body>
            Choose 11 starters, including captain and keeper, then up to 4 reserves. Selected {ids.length}/15
          </Body>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
            {team.members?.map((m) => {
              const pos = ids.indexOf(m.id);
              return (
                <Chip
                  key={m.id}
                  selected={pos >= 0}
                  label={
                    (pos < 0 ? '' : pos < 11 ? pos + 1 + ' · ' : 'Reserve · ') +
                    m.scoreName +
                    (team.captain === m.scoreName ? ' C' : '') +
                    (team.keeper === m.scoreName ? ' WK' : '')
                  }
                  onPress={() => {
                    if (!busy)
                      select((xs) =>
                        xs.includes(m.id) ? xs.filter((x) => x !== m.id) : xs.length < 15 ? [...xs, m.id] : xs
                      );
                  }}
                />
              );
            })}
          </View>
          <Action label="Submit for approval" disabled={busy || ids.length < 11} onPress={() => void act()} />
        </>
      )}
      {!!(error || clubs.error || entries.error) && <Body>{error || clubs.error || entries.error}</Body>}
    </View>
  );
}
