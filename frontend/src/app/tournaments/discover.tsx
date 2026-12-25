import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Action, Back, Body, Card, Chip, Empty, ErrorBanner, Heading, Screen } from '../../components/ui';
import { api, useCloud } from '../../lib/cloud';
import { useClubTeams } from '../../lib/cricket';
import { livePath, useLiveResource } from '../../lib/live-tournament';
import { formatLabel } from '../../../../shared/tournament/index';
import type { Listing } from '../../../../shared/live-tournament/types';
import type { ClubTeamDetail } from '../../../../shared/cricket/types';
import { useTheme } from '../../lib/theme';

export default function Discover() {
  const [offset, setOffset] = useState(0);
  const { session } = useCloud();
  return <Page key={offset + ':' + session?.user.id} token={session?.access_token} offset={offset} move={setOffset} />;
}

function Page({ offset, move, token }: { offset: number; move: (n: number) => void; token?: string }) {
  const { palette } = useTheme();
  const list = useLiveResource<Listing[]>('/public/tournaments?offset=' + offset, '', 20000);
  const [picked, pick] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'All' | 'Open entry' | 'Knockout' | 'League'>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (list.value ?? []).filter((t) => {
      if (filter === 'Open entry' && t.phase !== 'registration') return false;
      if (filter === 'Knockout' && t.format !== 'knockout' && t.format !== 'group-knockout') return false;
      if (filter === 'League' && (t.format === 'knockout' || t.format === 'group-knockout')) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.ground.toLowerCase().includes(q) ||
        formatLabel(t.format).toLowerCase().includes(q)
      );
    });
  }, [list.value, query, filter]);

  return (
    <Screen>
      <Back title="Discover tournaments" />
      <Body muted>Watch without signing in. Registered team owners can enter an open competition.</Body>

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
          placeholder="Search name, ground, or format…"
          placeholderTextColor={palette.placeholder}
          style={{ flex: 1, color: palette.ink, fontSize: 14.5, paddingVertical: 8 }}
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={palette.sub} />
          </Pressable>
        )}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(['All', 'Open entry', 'League', 'Knockout'] as const).map((f) => (
          <Chip key={f} label={f} selected={filter === f} onPress={() => setFilter(f)} />
        ))}
      </View>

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
          title="No matching tournaments"
          detail={query.trim() || filter !== 'All' ? 'Adjust your search or filter to see more events.' : 'No public tournaments here yet.'}
        />
      )}
      {filtered.map((t) => (
        <Card key={t.id} style={{ gap: 10 }}>
          <Body muted>
            {t.phase.toUpperCase()} · {t.count} teams
          </Body>
          <Heading>{t.name}</Heading>
          <Body>
            {formatLabel(t.format)} · {t.overs} overs{t.ground ? ' · ' + t.ground : ''}
          </Body>
          <Action
            secondary
            label="Watch live matches"
            onPress={() => router.push({ pathname: '/live-matches', params: { tournamentId: t.id, name: t.name } })}
          />
          {t.phase === 'registration' && (
            <Action
              label={
                picked === t.id
                  ? 'Close entry'
                  : token
                    ? 'Register team / check entry'
                    : 'Sign in to register'
              }
              onPress={() => (token ? pick(picked === t.id ? '' : t.id) : router.push('/(tabs)/profile'))}
            />
          )}
          {token&&<Action secondary label="Follow and view updates" onPress={()=>router.push({pathname:"/tournaments/community",params:{id:t.id,name:t.name}})}/>}
          {token && picked === t.id && t.phase === 'registration' && <Entry token={token} id={t.id} />}
        </Card>
      ))}
      {offset > 0 && <Action secondary label="Previous page" onPress={() => move(offset - 25)} />}
      {list.value?.length === 25 && <Action secondary label="More tournaments" onPress={() => move(offset + 25)} />}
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
