import { useCallback, useMemo, useRef } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image, StyleSheet, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { derive } from '../../../../shared/scoring-engine/index';
import { localPlayerCareer } from '../../../../shared/scoring-engine/analytics';
import { BrandLockup } from '../../components/Brand';
import { CricketArt, IllustratedEmpty } from '../../components/CricketArt';
import { CompactScoreCard, HomeStatStrip, LiveNowStrip } from '../../components/HomeCards';
import { SharedList } from '../../components/SharedList';
import { Action, Badge, Body, Card, Heading, IconButton, Loading, Screen, Title, s } from '../../components/ui';
import { useCapabilities } from '../../lib/capabilities';
import { useCloud } from '../../lib/cloud';
import { useData } from '../../lib/data';
import { shouldShowWelcome } from '../../lib/preferences';
import { recentMatches } from '../../lib/recent';
import { useTheme } from '../../lib/theme';

export default function Home() {
  const { recoveryCount, data, ready, error } = useData();
  const { palette, isDark } = useTheme();
  const { session, loading } = useCloud();
  const { state: accountState, can, checkConnectivity } = useCapabilities();
  const offerShown = useRef(false);

  const canJoinShared = can('shared_matches');
  const canDiscover = can('tournament_discovery');
  const showOfflineBadge = accountState === 'AUTHENTICATED_OFFLINE';

  useFocusEffect(
    useCallback(() => {
      if (ready && !loading && !offerShown.current && shouldShowWelcome(data.preferences, data, !!session)) {
        const timer = setTimeout(() => {
          offerShown.current = true;
          router.push('/onboarding');
        }, 0);
        return () => clearTimeout(timer);
      }
    }, [ready, loading, data, session])
  );

  const summaries = useMemo(
    () => recentMatches(data.matches).map((match) => ({ match, state: derive(match) })),
    [data.matches]
  );

  const trackedName = (session?.user.user_metadata?.full_name as string | undefined) || data.name;
  const career = useMemo(
    () => (trackedName ? localPlayerCareer(data.matches, trackedName, data.playerLinks) : null),
    [data.matches, trackedName, data.playerLinks]
  );

  if (error) {
    return (
      <Screen>
        <Title>Storage unavailable</Title>
        <Body>{error}</Body>
      </Screen>
    );
  }
  if (!ready) return <Loading />;

  const ongoing = summaries.filter((m) => m.state.phase !== 'completed');
  const recent = summaries.filter((m) => m.state.phase === 'completed').slice(0, 3);
  const resumeMatch = ongoing[0];

  return (
    <Screen compact>
      {/* Recovery notices when present */}
      {!recoveryCount && data.backup.restoring && !data.backup.enabled && (
        <Card>
          <Heading>Cloud backup paused</Heading>
          <Body>Sync was interrupted. Your local scorecards are safe. Review them before reconnecting.</Body>
          <Action secondary label="Review backup" onPress={() => router.push('/backup')} />
        </Card>
      )}
      {recoveryCount > 0 && (
        <Card>
          <Heading>Backup paused for recovery</Heading>
          <Body>
            {recoveryCount} saved {recoveryCount === 1 ? 'match is' : 'matches are'} unreadable. Your original data
            stays on this device. Do not clear storage.
          </Body>
        </Card>
      )}

      {/* Size the stadium to the full header, including the Tournaments card. */}
      <View style={styles.hero}>
        <View pointerEvents="none" accessible={false} style={styles.backdrop}>
          <Image
            source={require('../../../assets/cricket/home-stadium.jpg')}
            accessible={false}
            fadeDuration={0}
            resizeMode="cover"
            style={styles.stadium}
          />
          <LinearGradient
            colors={isDark ? ['#181024FA', '#211432DA', '#21143244'] : ['#FCF6FADA', '#F3EBFF88', '#F3EBFF00']}
            locations={[0, 0.44, 0.88]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={isDark ? ['#181024', '#18102400', '#18102400', '#201331'] : ['#F6EDFC', '#F6EDFC00', '#F6EDFC00', '#EEE3FA']}
            locations={[0, 0.16, 0.78, 1]}
            style={StyleSheet.absoluteFill}
          />
        </View>
        {/* Header (Notifications shortcut at top right; Profile lives in the floating bottom bar) */}
        <View style={s.between}>
          <BrandLockup />
          <View style={s.row}>
            {showOfflineBadge && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Retry connection"
                onPress={() => void checkConnectivity()}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 14,
                  backgroundColor: isDark ? '#3F3019' : '#FBF0D9',
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Ionicons name="cloud-offline-outline" size={14} color={isDark ? '#F5C469' : '#B26A0E'} />
                <Text style={{ fontSize: 11, fontWeight: '800', color: isDark ? '#F5C469' : '#B26A0E' }}>Offline · Retry</Text>
              </Pressable>
            )}
            <IconButton label="Notifications" icon="notifications-outline" onPress={() => router.push('/notifications')} />
          </View>
        </View>

        {/* Personalized Greeting */}
        <View style={{ gap: 2 }}>
          <Title>{data.name ? `Hey, ${data.name}!` : 'Ready to play?'}</Title>
          <Text style={{ fontSize: 13, color: palette.sub, fontWeight: '600' }}>
            {ongoing.length
              ? `${ongoing.length} ${ongoing.length === 1 ? 'match' : 'matches'} waiting to resume`
              : 'Every ball. Every story.'}
          </Text>
        </View>

        {/* Primary Actions — strictly capability-driven (no disabled login spam for guests) */}
        {canJoinShared ? (
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Action label="Start match" icon="add" onPress={() => router.push('/create-match')} />
            </View>
            <View style={{ flex: 1 }}>
              <Action label="Join match" icon="qr-code-outline" secondary onPress={() => router.push('/join')} />
            </View>
          </View>
        ) : (
          <Action label="Start local match" icon="add" onPress={() => router.push('/create-match')} />
        )}

        {/* Tournaments button — prominent create/view entry inside top hero section */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tournaments"
          onPress={() => router.push(canDiscover ? '/tournaments/discover' : '/tournaments')}
        >
          <Card style={{ padding: 14 }}>
            <View style={s.row}>
              <CricketArt kind="ground" size={62} />
              <View style={{ flex: 1, gap: 2 }}>
                <Heading>Tournaments</Heading>
                <Body muted>
                  {canDiscover ? 'Discover tournaments, follow events or register a team'
                    : data.tournaments.length ? `${data.tournaments.length} saved on this device`
                    : 'Create fixtures and track your local league'}
                </Body>
              </View>
              <Ionicons name="chevron-forward" size={20} color={palette.accent} />
            </View>
          </Card>
        </Pressable>
      </View>

      {/* Online quick entry to discover public tournaments */}
      {canDiscover && (
        <View style={{ flexDirection: 'row', gap: 9 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="On-device tournaments"
            onPress={() => router.push('/tournaments')}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: palette.card,
              borderColor: palette.cardBorder,
              borderWidth: 1,
              borderRadius: 18,
              paddingHorizontal: 13,
              paddingVertical: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Ionicons name="phone-portrait-outline" size={20} color={palette.accent} />
            <Text style={{ fontSize: 13, fontWeight: '800', color: palette.ink }} numberOfLines={1}>
              On device
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Watch live matches"
            onPress={() => router.push('/live-matches')}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: palette.card,
              borderColor: palette.cardBorder,
              borderWidth: 1,
              borderRadius: 18,
              paddingHorizontal: 13,
              paddingVertical: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Ionicons name="radio-outline" size={20} color={palette.accent} />
            <Text style={{ fontSize: 13, fontWeight: '800', color: palette.ink }} numberOfLines={1}>
              Live matches
            </Text>
          </Pressable>
        </View>
      )}

      {/* Public live tournament matches happening right now */}
      {canDiscover && session && <LiveNowStrip token={session.access_token} />}

      {/* Priority: Resume Active Match */}
      {resumeMatch && (
        <View style={{ gap: 8 }}>
          <View style={s.between}>
            <Heading>{ongoing.length > 1 ? `Active matches (${ongoing.length})` : 'Resume match'}</Heading>
            {ongoing.length > 1 && (
              <Pressable onPress={() => router.push('/(tabs)/matches')}>
                <Text style={{ color: palette.accent, fontSize: 12.5, fontWeight: '700' }}>See all</Text>
              </Pressable>
            )}
          </View>
          {ongoing.length === 1 ? (
            <CompactScoreCard match={resumeMatch.match} state={resumeMatch.state} />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingRight: 4 }}
            >
              {ongoing.slice(0, 6).map((m) => (
                <CompactScoreCard key={m.match.config.id} match={m.match} state={m.state} horizontal />
              ))}
            </ScrollView>
          )}
        </View>
      )}

      {/* Online Shared Matches (hidden automatically for guests & offline authenticated users) */}
      {canJoinShared && <SharedList compact />}

      {/* Compact Personal Stats (strictly real local data) */}
      {career && career.matches > 0 && (
        <View style={{ gap: 7 }}>
          <View style={s.between}>
            <Heading>Your stats</Heading>
            <Pressable onPress={() => router.push('/(tabs)/profile')}>
              <Text style={{ color: palette.accent, fontSize: 12.5, fontWeight: '700' }}>Profile</Text>
            </Pressable>
          </View>
          <HomeStatStrip
            matches={career.matches}
            runs={career.runs}
            wickets={career.wickets}
            wins={career.wins}
          />
        </View>
      )}

      {/* Locally Created Teams (compact horizontal strip) */}
      {data.teams.length > 0 && (
        <View style={{ gap: 7 }}>
          <View style={s.between}>
            <Heading>Your teams</Heading>
            <Pressable onPress={() => router.push('/(tabs)/teams')}>
              <Text style={{ color: palette.accent, fontSize: 12.5, fontWeight: '700' }}>Manage</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {data.teams.slice(0, 8).map((team) => (
              <Pressable
                key={team.id}
                accessibilityRole="button"
                accessibilityLabel={`Open team ${team.name}`}
                onPress={() => router.push({ pathname: '/team-editor', params: { id: team.id } })}
                style={({ pressed }) => ({
                  width: 112,
                  backgroundColor: palette.card,
                  borderColor: palette.cardBorder,
                  borderWidth: 1,
                  borderRadius: 18,
                  padding: 10,
                  alignItems: 'center',
                  gap: 6,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Badge team={team} size={36} />
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: palette.ink }}>
                  {team.name}
                </Text>
                <Text style={{ fontSize: 10.5, color: palette.sub }}>{team.players.length} players</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Recent Completed Matches */}
      <View style={{ gap: 8 }}>
        <View style={s.between}>
          <Heading>Recent matches</Heading>
          {recent.length > 0 && (
            <Pressable onPress={() => router.push('/(tabs)/matches')}>
              <Text style={{ color: palette.accent, fontSize: 12.5, fontWeight: '700' }}>See all</Text>
            </Pressable>
          )}
        </View>
        {recent.length ? (
          recent.map((m) => <CompactScoreCard key={m.match.config.id} match={m.match} state={m.state} />)
        ) : (
          <IllustratedEmpty
            kind="chart"
            title="No results yet"
            detail={resumeMatch ? 'Finish your current match to see its scorecard here.' : 'Your completed scorecards will appear here.'}
            action={resumeMatch
              ? { label: 'View matches', onPress: () => router.push('/(tabs)/matches') }
              : { label: 'Start a match', onPress: () => router.push('/create-match') }}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginHorizontal: -14,
    marginTop: -14,
    paddingHorizontal: 14,
    paddingTop: 14,
    gap: 12,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    // Fade into the gap before the next row without adding extra spacing.
    bottom: -12,
    overflow: 'hidden',
    alignItems: 'flex-end',
  },
  stadium: {
    // Keep the floodlights on the right when a long greeting increases the height.
    height: '100%',
    minWidth: '100%',
    aspectRatio: 2,
  },
});
