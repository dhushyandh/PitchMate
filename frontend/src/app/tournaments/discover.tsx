import { TournamentAction } from '../../components/TournamentLayout';
import { useData } from '../../lib/data';
import { draftFor } from '../../lib/tournament-access';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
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
type StatusFilter = 'All' | 'Registration open' | 'Upcoming' | 'Live' | 'Completed';
type FormatFilter = 'All' | 'League' | 'Knockout';
type OversFilter = 'All' | '≤10' | '11–20' | '21+';

export default function Discover() {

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

  return <Page key={session.user.id} token={session.access_token} />;
}

function Page({ token }: { token: string }) {
  const [offset, move] = useState(0);
  const { data, actor } = useData();
  const draft = draftFor(data, actor);
  const { palette } = useTheme();
  const [hubTab, setHubTab] = useState<HubTab>('Discover');
  const list = useLiveResource<Listing[]>('/public/tournaments?offset=' + offset, token, 20000);
  const follows = useLiveResource<{ tournamentIds: string[] }>('/tournaments/following', token, 60000);
  const mine = useLiveResource<LiveListItem[]>('/live-tournaments?offset=0', token, 30000);
  const owned = mine.value?.filter(t => t.role === 'owner') ?? [];
  const scoring = mine.value?.filter(t => t.role === 'scorer') ?? [];
  const registrations = list.value?.filter(t => t.phase === 'registration' && (!t.registrationState || t.registrationState === 'open')) ?? [];
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [locationFilter, setLocationFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('All');
  const [oversFilter, setOversFilter] = useState<OversFilter>('All');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = Number(statusFilter !== 'All') + Number(!!locationFilter) + Number(formatFilter !== 'All') + Number(oversFilter !== 'All');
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
      if (hubTab === 'Following' && !followedIds.includes(t.id)) return false;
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
      if (oversFilter === '21+' && t.overs <= 20) return false;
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
      <Back title="Tournaments" right={
        <Pressable accessibilityRole="button" accessibilityLabel={draft?'Resume draft':'Create tournament'}
          onPress={()=>router.push('/tournaments/create')}
          style={{width:42,height:42,borderRadius:21,backgroundColor:palette.accent,alignItems:'center',justifyContent:'center'}}>
          <Ionicons name={draft?'create-outline':'add'} size={23} color="#fff"/>
        </Pressable>
      } />
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: palette.divider }}>
        {([['Discover','Discover','compass-outline'], ['My tournaments','Mine','trophy-outline'],
          ['Following','Following','bookmark-outline'], ['Registrations','Register','people-outline']] as const).map(([key,label,icon]) => {
          const active = hubTab === key;
          const color = active ? palette.accent : palette.sub;
          return (
            <Pressable key={key} accessibilityRole="tab" accessibilityLabel={key} accessibilityState={{selected:active}}
              onPress={() => { setHubTab(key); move(0); }}
              style={{ flex:1, alignItems:'center', paddingVertical:8, gap:4, borderBottomWidth:3,
                borderBottomColor:active ? palette.accent : 'transparent' }}>
              <Ionicons name={icon} size={19} color={color} />
              <Text style={{fontSize:12, fontWeight:active?'800':'600', color}}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {hubTab === 'My tournaments' ? (
        <View style={{ gap: 10 }}>
          <View style={s.row}>
            <TournamentAction icon="add" primary label={draft ? 'Resume draft' : 'Create'} onPress={() => router.push('/tournaments/create')} />
            <TournamentAction icon="phone-portrait-outline" label="On device" onPress={() => router.push('/tournaments')} />
          </View>
          {mine.loading && <ActivityIndicator color={palette.accent} />}
          {!!mine.error && <ErrorBanner message={mine.error} onRetry={() => void mine.refresh()} />}
          {([['Created by me', owned], ['Scoring assignments', scoring]] as const).map(([label, events]) =>
            events.length > 0 && (
              <View key={label} style={{ gap: 8 }}>
                <Heading>{label}</Heading>
                {events.map(t => (
                  <Pressable key={t.id} accessibilityRole="button"
                    onPress={() => router.push({ pathname: t.role === 'owner' ? '/tournaments/manage' : '/tournaments/online', params: {id:t.id} })}>
                    <Card style={{ gap: 4 }}>
                      <View style={s.between}>
                        <Heading>{t.name}</Heading>
                        <Ionicons name="chevron-forward" size={18} color={palette.sub} />
                      </View>
                      <Body muted>{formatLabel(t.format)} · {t.role === 'owner' ? 'Manage tournament' : 'View my fixtures'}</Body>
                    </Card>
                  </Pressable>
                ))}
              </View>
            )
          )}
          {!mine.loading && !mine.error && !owned.length && !scoring.length && (
            <Empty title="No events yet" detail="Events you create and fixtures you score will appear here." />
          )}
          {mine.value?.length === 50 && <Action secondary label="All my events" onPress={() => router.push('/tournaments/live')} />}
          <Action secondary label="Join as fixture scorer" icon="key-outline" onPress={() => router.push('/join-tournament')} />
        </View>
      ) : hubTab === 'Registrations' ? (
        <View style={{ gap: 10 }}>
          <Heading>Open registrations</Heading>
          {list.loading && <ActivityIndicator color={palette.accent}/>}
          {!!list.error && <ErrorBanner message={list.error} onRetry={() => void list.refresh()} />}
          {registrations.map((t) => (
            <Card key={t.id} style={{ gap: 8 }}>
              <Heading>{t.name}</Heading>
              <Body muted>{formatLabel(t.format)} · {t.overs} overs · {t.ground || 'Venue TBC'}</Body>
              <Action
                label={owned.some(item=>item.id===t.id)?'Review applications':'Register team'}
                onPress={() => router.push(owned.some(item=>item.id===t.id)
                  ? {pathname:'/tournaments/manage',params:{id:t.id,area:'teams'}}
                  : {pathname:'/tournaments/public',params:{id:t.id,apply:'1'}})}
              />
            </Card>
          ))}
          {!list.loading && !list.error && !registrations.length && (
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
              placeholder="Search tournaments…"
              placeholderTextColor={palette.placeholder}
              style={{ flex: 1, color: palette.ink, fontSize: 14.5, paddingVertical: 8 }}
            />
            {query.length > 0 && (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={palette.sub} />
              </Pressable>
            )}
            <Pressable accessibilityRole="button" accessibilityLabel="Filters" accessibilityState={{ expanded:filtersOpen }}
              onPress={()=>setFiltersOpen(!filtersOpen)} style={{flexDirection:'row',alignItems:'center',gap:4,minHeight:44}}>
              <Ionicons name="options-outline" size={20} color={palette.accent} />
              <Text style={{fontSize:12,fontWeight:'700',color:palette.accent}}>Filters{filterCount ? ' ('+filterCount+')' : ''}</Text>
            </Pressable>
          </View>

          {filtersOpen && (
            <Card style={{gap:10}}>
              <View style={s.between}>
                <Heading>Filters</Heading>
                <Pressable accessibilityRole="button" hitSlop={8} onPress={()=>{
                  setLocationFilter('');setFormatFilter('All');setOversFilter('All');setStatusFilter('All');
                }}>
                  <Text style={{color:palette.accent,fontWeight:'700'}}>Clear all</Text>
                </Pressable>
              </View>
              <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
                {(['All','Registration open','Upcoming','Live','Completed'] as const).map(f =>
                  <Chip key={f} label={f==='All'?'All stages':f} selected={statusFilter===f} onPress={()=>setStatusFilter(f)} />)}
              </View>
              {(locations.length > 0 || !!locationFilter) && <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
                <Chip label="All locations" selected={!locationFilter} onPress={() => setLocationFilter('')} />
                {[...new Set([...locations,locationFilter])].filter(Boolean).map(loc =>
                  <Chip key={loc} label={loc} selected={locationFilter===loc} onPress={()=>setLocationFilter(locationFilter===loc?'':loc)} />)}
              </View>}
              <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
                {(['All','League','Knockout'] as const).map(f =>
                  <Chip key={f} label={f==='All'?'All formats':f} selected={formatFilter===f} onPress={()=>setFormatFilter(f)} />)}
              </View>
              <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
                {(['≤10','11–20','21+'] as const).map(f =>
                  <Chip key={f} label={f+' ov'} selected={oversFilter===f} onPress={()=>setOversFilter(oversFilter===f?'All':f)} />)}
              </View>
            </Card>
          )}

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
                  ? 'Tap the bookmark on a tournament to follow it across devices.'
                  : 'Adjust your search or filters to see more competitions.'
              }
            />
          )}
          {filtered.map((t) => {
            const isFollowing = followedIds.includes(t.id);
            const creator = owned.some(item => item.id === t.id);
            const scorer = scoring.some(item => item.id === t.id);
            const registration = t.phase.toLowerCase() === 'registration';
            const isRegOpen = registration && (!t.registrationState || t.registrationState==='open');
            const isLive = t.phase.toLowerCase() === 'live' || t.phase.toLowerCase() === 'published';
            const isDone = t.phase.toLowerCase() === 'completed';
            const statusText = isRegOpen ? 'Registration open' : registration && t.registrationState==='closed'
              ? 'Registration closed' : isLive ? 'Live' : isDone ? 'Completed' : t.phase==='cancelled' ? 'Cancelled' : t.phase==='paused' ? 'Paused' : 'Upcoming';
            const dotColor = isRegOpen ? palette.green : isLive ? palette.pink : isDone ? palette.sub : palette.accent;
            return (
              <Card key={t.id} style={{gap:14,padding:16,borderRadius:22}}>
                <View style={{flexDirection:'row',alignItems:'center',gap:10}}>
                  <View style={{width:44,height:48,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:palette.accentSoft}}>
                    <Ionicons name="trophy" size={22} color={palette.accent}/>
                  </View>
                  <View style={{flex:1,gap:4}}>
                    <Text style={{fontWeight:'800',fontSize:18,color:palette.ink}}>{t.name}</Text>
                    <Text style={{fontWeight:'600',fontSize:12.5,color:palette.sub}}>{formatLabel(t.format)} · {t.overs} overs</Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={isFollowing?'Unfollow '+t.name:'Follow '+t.name}
                    accessibilityState={{selected:isFollowing}} onPress={()=>void toggleFollow(t.id)}
                    style={{width:40,height:44,alignItems:'center',justifyContent:'center'}}>
                    <Ionicons name={isFollowing?'bookmark':'bookmark-outline'} size={23} color={palette.accent}/>
                  </Pressable>
                </View>
                <View style={{gap:8,paddingVertical:12,borderColor:palette.divider,borderTopWidth:1,borderBottomWidth:1}}>
                  <View style={{flexDirection:'row',alignItems:'center',gap:7}}>
                    <Ionicons name="location-outline" size={16} color={palette.sub}/>
                    <Text style={{color:palette.ink,fontSize:13,flex:1}}>{t.ground||'Venue pending'}</Text>
                    <Ionicons name="people-outline" size={16} color={palette.sub}/>
                    <Text style={{color:palette.ink,fontSize:13}}>{t.count} {t.count===1?'team':'teams'}{registration?' approved':''}</Text>
                  </View>
                  <View style={{flexDirection:'row',alignItems:'center',gap:8,paddingLeft:4}}>
                    <View style={{width:8,height:8,borderRadius:4,backgroundColor:dotColor}}/>
                    <Text style={{fontSize:13,fontWeight:'700',color:dotColor}}>{statusText}</Text>
                  </View>
                </View>
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Action secondary={creator||scorer||isRegOpen||isLive}
                      label="View details"
                      onPress={() => router.push({ pathname: '/tournaments/public', params: { id: t.id } })}
                    />
                  </View>
                  {creator || scorer ? (
                    <View style={{flex:1}}>
                      <Action label={creator ? 'Manage' : 'My fixtures'}
                        onPress={() => router.push({ pathname: creator ? '/tournaments/manage' : '/tournaments/online', params:{id:t.id} })} />
                    </View>
                  ) : isRegOpen ? (
                    <View style={{ flex: 1 }}>
                      <Action
                        label="Register team"
                        onPress={() => router.push({pathname:'/tournaments/public',params:{id:t.id,apply:'1'}})}
                      />
                    </View>
                  ) : isLive && (
                    <View style={{ flex: 1 }}>
                      <Action
                        label="Watch live"
                        onPress={() => router.push({ pathname: '/live-matches', params: { tournamentId: t.id, name: t.name } })}
                      />
                    </View>
                  )}
                </View>
              </Card>
            );
          })}
        </>
      )}
      {hubTab !== 'My tournaments' && offset > 0 && <Action secondary label="Previous page" onPress={() => move(offset - 25)} />}
      {hubTab !== 'My tournaments' && list.value?.length === 25 && <Action secondary label="More tournaments" onPress={() => move(offset + 25)} />}
    </Screen>
  );
}
