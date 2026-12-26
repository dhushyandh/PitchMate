import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Action, Back, Body, Card, Chip, Empty, ErrorBanner, Heading, Screen, s } from '../../components/ui';
import { useCapabilities } from '../../lib/capabilities';
import { api, useCloud } from '../../lib/cloud';
import { useLiveResource } from '../../lib/live-tournament';
import { formatLabel } from '../../../../shared/tournament/index';
import type { Listing, LiveListItem } from '../../../../shared/live-tournament/types';
import { useTheme } from '../../lib/theme';

type HubTab = 'Discover' | 'Following' | 'My tournaments' | 'Registrations';
type StatusFilter = 'All' | 'Registration open' | 'Upcoming' | 'Live' | 'Completed' | 'Following';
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
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [locationFilter, setLocationFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('All');
  const [oversFilter, setOversFilter] = useState<OversFilter>('All');
  const followLock = useRef(false);

  const followedIds = useMemo(() => follows.value?.tournamentIds ?? [], [follows.value]);
  const locations = useMemo(() => {
    const set = new Set<string>();
    for (const t of list.value ?? []) {
      const g = t.ground?.trim();
      if (g) set.add(g);
    }
    return [...set].slice(0, 8);
  }, [list.value]);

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
      if ((hubTab === 'Following' || statusFilter === 'Following') && !followedIds.includes(t.id)) return false;
      const p = t.phase.toLowerCase();
      if (statusFilter === 'Registration open' && (p !== 'registration'||(t.registrationState&&t.registrationState!=='open'))) return false;
      if (statusFilter === 'Upcoming' && !['registration', 'scheduled', 'draft'].includes(p)) return false;
      if (statusFilter === 'Live' && !['live', 'published'].includes(p)) return false;
      if (statusFilter === 'Completed' && p !== 'completed') return false;
      if (locationFilter && t.ground?.trim().toLowerCase() !== locationFilter.toLowerCase()) return false;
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
  }, [list.value, hubTab, followedIds, query, statusFilter, locationFilter, formatFilter, oversFilter]);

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
                label={'View registration'}
                onPress={() => router.push({pathname:'/tournaments/public',params:{id:t.id,apply:'1'}})}
              />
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
            {(['All', 'Registration open', 'Upcoming', 'Live', 'Completed', 'Following'] as const).map((f) => (
              <Chip key={f} label={f} selected={statusFilter === f} onPress={() => setStatusFilter(f)} />
            ))}
          </ScrollView>

          {locations.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <Chip label="All locations" selected={!locationFilter} onPress={() => setLocationFilter('')} />
              {locations.map((loc) => (
                <Chip
                  key={loc}
                  label={loc}
                  selected={locationFilter === loc}
                  onPress={() => setLocationFilter(locationFilter === loc ? '' : loc)}
                />
              ))}
            </ScrollView>
          )}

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
            const registration = t.phase.toLowerCase() === 'registration';
            const isRegOpen = registration && (!t.registrationState || t.registrationState==='open');
            const isLive = t.phase.toLowerCase() === 'live' || t.phase.toLowerCase() === 'published';
            const isDone = t.phase.toLowerCase() === 'completed';
            const statusText = isRegOpen ? 'Registration open' : t.registrationState==='closed'?'Registration closed':isLive ? 'Live' : isDone ? 'Completed' : 'Upcoming';
            const dotColor = isRegOpen ? palette.green : isLive ? palette.pink : isDone ? palette.sub : palette.accent;
            return (
              <Card key={t.id} style={{ gap: 10 }}>
                <View style={s.between}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Heading>{t.name}</Heading>
                    <Body muted>
                      {(t.ground ? t.ground + ' · ' : '')}T{t.overs} · {formatLabel(t.format)}
                    </Body>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void toggleFollow(t.id)}
                    style={{
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 12,
                      backgroundColor: isFollowing ? palette.accentSoft : palette.chipBg,
                    }}
                  >
                    <Text style={{ fontSize: 11.5, fontWeight: '800', color: palette.accent }}>
                      {isFollowing ? 'Following' : 'Follow'}
                    </Text>
                  </Pressable>
                </View>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} />
                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: dotColor }}>{statusText}</Text>
                </View>

                <Body muted>
                  {t.count} {t.count === 1 ? 'team' : 'teams'} approved
                  {!registration ? ' · Registration closed' : ''}
                </Body>

                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Action
                      label="View tournament"
                      onPress={() => router.push({ pathname: '/tournaments/public', params: { id: t.id } })}
                    />
                  </View>
                  {isRegOpen ? (
                    <View style={{ flex: 1 }}>
                      <Action
                        secondary
                        label={'Register team'}
                        onPress={() => router.push({pathname:'/tournaments/public',params:{id:t.id,apply:'1'}})}
                      />
                    </View>
                  ) : isLive && (
                    <View style={{ flex: 1 }}>
                      <Action
                        secondary
                        label="Watch live"
                        onPress={() => router.push({ pathname: '/live-matches', params: { tournamentId: t.id, name: t.name } })}
                      />
                    </View>
                  )}
                </View>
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
