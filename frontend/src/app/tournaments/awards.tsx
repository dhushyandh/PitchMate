import { useShareStudio } from '../../lib/share-studio';
import {LocalOrganizer} from '../../components/LocalOrganizer';
import { useMemo } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { tournamentView } from '../../../../shared/tournament/index';
import { suggestTournamentAwards } from '../../../../shared/tournament/awards';
import { useData } from '../../lib/data';
import { Action, Back, Body, Card, Empty, Heading, Loading, Screen } from '../../components/ui';
import { AwardCard } from '../../components/TournamentV2Cards';
import { Panel } from '../../components/Highlights';
import { useTheme } from '../../lib/theme';

export default function TournamentAwards() {
  const {id} = useLocalSearchParams<{id:string}>();
  return <LocalOrganizer id={id}><Editor key={id} /></LocalOrganizer>;
}
function Editor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, ready } = useData();
  const { palette } = useTheme();
  const studio = useShareStudio();

  const tournament = data.tournaments.find((t) => t.id === id);
  const view = useMemo(
    () => (tournament ? tournamentView(tournament, data.matches, true) : null),
    [tournament, data.matches]
  );
  const awards = useMemo(
    () => (view ? suggestTournamentAwards(view.leaders) : []),
    [view]
  );

  if (!ready) return <Loading />;
  if (!tournament || !view) {
    return (
      <Screen>
        <Back title="Awards" />
        <Empty title="Tournament not found" detail="Return to tournaments and open a valid competition." />
      </Screen>
    );
  }

  return (
    <Screen>
      <Back title="Tournament awards" />
      <Panel>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{
              width: 50,
              height: 50,
              borderRadius: 16,
              backgroundColor: 'rgba(255,255,255,0.16)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="trophy" size={26} color="#FFE4A0" />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 1.1, color: '#E3C6FF' }}>
              {view.finished ? 'CHAMPIONS & HONOURS' : 'LIVE AWARD RACE'}
            </Text>
            <Text style={{ fontFamily: 'PlusJakartaSans_800ExtraBold', fontSize: 20, color: '#FFFFFF' }}>
              {tournament.name}
            </Text>
            <Text style={{ fontSize: 12.5, color: '#EFE4FF' }}>
              {view.champion
                ? `Champion · ${view.champion.name}`
                : `${view.completed}/${view.total} fixtures resolved`}
            </Text>
          </View>
        </View>
      </Panel>

      <Card style={{ gap: 6, padding: 13 }}>
        <Heading>Automatic award suggestions</Heading>
        <Body muted>
          Calculated strictly from completed recorded scorecards. Minimum qualification thresholds: 12 balls for Best Strike Rate, 2 overs for Best Economy. Player of the Tournament MVP = 1 pt/run + 20 pts/wicket + 1 pt/4 + 2 pts/6.
        </Body>
      </Card>

      {view.finished && view.champion && (
        <Card style={{ gap: 6 }}>
          <Heading>Champion & Runner-up</Heading>
          <Body>🏆 Champion: {view.champion.name}</Body>
          {view.table.length > 1 && (
            <Body muted>
              Runner-up: {view.table.find((r) => r.team.id !== view.champion!.id)?.team.name ?? '—'}
            </Body>
          )}
        </Card>
      )}

      {awards.map((award) => (
        <AwardCard key={award.id} award={award} />
      ))}

      <View style={{ gap: 8, paddingTop: 4 }}>
        <Action
          label="Create champions poster"
          icon="image-outline"
          onPress={() => studio.openTournament({
            name:tournament.name, format:tournament.format, completed:view.completed, total:view.total,
            finished:view.finished, champion:view.champion, table:view.table, leaders:view.leaders, origin:'offline',
          })}
        />
        <Action
          label="Back to standings"
          icon="podium-outline"
          secondary
          onPress={() => router.back()}
        />
      </View>

      {!view.leaders.length && (
        <Text style={{ textAlign: 'center', fontSize: 12, color: palette.sub }}>
          Complete a match to populate the tournament leaderboard and awards.
        </Text>
      )}
    </Screen>
  );
}
