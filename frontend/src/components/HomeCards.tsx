import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { oversText, recordedTotal, type Match, type ScoreState, type Side } from '../../../shared/scoring-engine/index';
import { useTheme } from '../lib/theme';
import { Badge } from './ui';

export const CompactScoreCard = React.memo(function CompactScoreCard({
  match,
  state,
  horizontal = false,
}: {
  match: Match;
  state: ScoreState;
  horizontal?: boolean;
}) {
  const { palette, isDark } = useTheme();
  const active = state.phase === 'scoring';
  const done = state.phase === 'completed';
  const innIndex = state.innings.length;
  const statusLabel = done
    ? 'Completed'
    : state.phase === 'setup'
      ? 'Ready'
      : state.phase === 'innings-break'
        ? 'Break'
        : innIndex === 2
          ? '2nd inn'
          : 'Live';

  const statusBg = active
    ? isDark ? '#153425' : '#E0F5EA'
    : done
      ? palette.chipBg
      : palette.accentSoft;
  const statusColor = active ? palette.green : done ? palette.sub : palette.accent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${match.config.teams[0].name} vs ${match.config.teams[1].name}`}
      onPress={() => router.push({ pathname: '/match/[id]', params: { id: match.config.id } })}
      style={({ pressed }) => ({
        width: horizontal ? 268 : '100%',
        backgroundColor: palette.card,
        borderColor: active ? palette.accent : palette.cardBorder,
        borderWidth: 1,
        borderRadius: 20,
        padding: 13,
        gap: 10,
        opacity: pressed ? 0.82 : 1,
      })}
    >
      {/* Top status row */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 8,
            paddingVertical: 3,
            borderRadius: 10,
            backgroundColor: statusBg,
          }}
        >
          {active && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor }} />}
          <Text style={{ fontSize: 10.5, fontWeight: '800', color: statusColor }}>{statusLabel}</Text>
        </View>
        <Text style={{ fontSize: 11, fontWeight: '600', color: palette.sub }} numberOfLines={1}>
          {match.config.overs} ov · {match.config.ground || 'Local'}
        </Text>
      </View>

      {/* Team rows */}
      <View style={{ gap: 7 }}>
        {match.config.teams.map((team, idx) => {
          const side = idx as Side;
          const inn = state.innings.find((x) => x.batting === side);
          const isBatting = active && state.innings.at(-1)?.batting === side;
          const score = inn
            ? `${inn.runs}/${inn.wickets}`
            : recordedTotal(state, match.config, side) ?? '—';
          return (
            <View key={team.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Badge team={team} size={28} />
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  fontSize: 13.5,
                  fontWeight: isBatting ? '800' : '600',
                  color: isBatting ? palette.ink : palette.sub,
                }}
              >
                {team.name}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
                <Text
                  style={{
                    fontSize: 15.5,
                    fontWeight: '800',
                    color: inn ? palette.ink : palette.sub,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {score}
                </Text>
                {inn && (
                  <Text style={{ fontSize: 11, fontWeight: '600', color: palette.sub, fontVariant: ['tabular-nums'] }}>
                    ({oversText(inn.balls)})
                  </Text>
                )}
              </View>
            </View>
          );
        })}
      </View>

      {/* Footer line */}
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: palette.divider,
          paddingTop: 8,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 11.5,
            fontWeight: '700',
            color: done ? palette.green : palette.accent,
          }}
        >
          {state.result || (active ? 'Tap to continue scoring' : state.phase === 'innings-break' ? 'Start 2nd innings' : 'Open match')}
        </Text>
        <Ionicons name="chevron-forward" size={15} color={palette.sub} />
      </View>
    </Pressable>
  );
});

export function HomeStatStrip({
  matches,
  runs,
  wickets,
  wins,
}: {
  matches: number;
  runs: number;
  wickets: number;
  wins: number;
}) {
  const { palette } = useTheme();
  const items = [
    ['Matches', matches],
    ['Runs', runs],
    ['Wickets', wickets],
    ['Wins', wins],
  ] as const;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="View career statistics"
      onPress={() => router.push('/(tabs)/profile')}
      style={({ pressed }) => ({
        flexDirection: 'row',
        backgroundColor: palette.card,
        borderColor: palette.cardBorder,
        borderWidth: 1,
        borderRadius: 20,
        paddingVertical: 12,
        paddingHorizontal: 8,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      {items.map(([label, val], idx) => (
        <View
          key={label}
          style={{
            flex: 1,
            alignItems: 'center',
            gap: 2,
            borderLeftWidth: idx === 0 ? 0 : 1,
            borderLeftColor: palette.divider,
          }}
        >
          <Text
            style={{
              fontSize: 19,
              fontFamily: 'PlusJakartaSans_800ExtraBold',
              color: palette.ink,
              fontVariant: ['tabular-nums'],
            }}
          >
            {val}
          </Text>
          <Text style={{ fontSize: 10.5, fontWeight: '700', color: palette.sub }}>{label}</Text>
        </View>
      ))}
    </Pressable>
  );
}
