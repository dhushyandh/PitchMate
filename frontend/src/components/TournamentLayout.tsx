import type { ComponentProps } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { formatLabel, type Tournament } from '../../../shared/tournament/index';
import { useTheme } from '../lib/theme';

type Summary = { finished: boolean; completed: number; total: number; champion?: { name: string } | null };

export function TournamentBanner({
  event,
  summary,
  role,
}: {
  event: Pick<Tournament, 'name' | 'format' | 'overs'> & {
    archived?: boolean;
    phase?: string;
  } & ({ teams: Tournament['teams'] } | { squadCount: number });
  summary: Summary;
  role?: string;
}) {
  const { completed, total, champion, finished } = summary;
  const phase = event.archived
    ? 'Archived'
    : event.phase === 'cancelled'
      ? 'Cancelled'
      : finished
        ? 'Completed'
        : event.phase === 'registration'
          ? 'Registration open'
          : (event.phase ?? (completed ? 'In progress' : 'Scheduled'));
  return (
    <View style={{ backgroundColor: '#241435', borderRadius: 25, overflow: 'hidden', padding: 17, gap: 13 }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image
          accessible={false}
          source={require('../../assets/cricket/stadium.jpg')}
          fadeDuration={0}
          resizeMode="cover"
          style={{ width: '100%', height: '100%' }}
        />
        <LinearGradient
          colors={['rgba(36,20,53,0.96)', 'rgba(36,20,53,0.82)', 'rgba(36,20,53,0.18)']}
          locations={[0, 0.56, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </View>
      <View style={{ gap: 6, paddingRight: '33%' }}>
        <Text
          style={{
            fontWeight: '700',
            color: '#E1C5FF',
            fontSize: 11,
            letterSpacing: 1.1,
            textTransform: 'uppercase',
          }}
        >
          {phase}
          {role ? ' · ' + role : ''}
        </Text>
        <Text
          style={{
            fontSize: 22,
            letterSpacing: -0.5,
            fontFamily: 'PlusJakartaSans_800ExtraBold',
            color: 'white',
          }}
        >
          {event.name}
        </Text>
        <Text style={{ fontSize: 13, lineHeight: 18, color: '#F1E2FF' }}>
          {formatLabel(event.format)} · {'teams' in event ? event.teams.length : event.squadCount} teams · {event.overs}
          {'\u00a0'}
          {event.overs === 1 ? 'over' : 'overs'}
        </Text>
      </View>
      {champion && <Text style={{ color: '#FFE4A0', fontWeight: '700' }}>Champion · {champion.name}</Text>}
      {total > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View
            style={{ height: 6, borderRadius: 4, backgroundColor: '#FFFFFF30', flex: 1, overflow: 'hidden' }}
          >
            <View
              style={{
                height: 6,
                borderRadius: 4,
                width: `${(100 * completed) / total}%`,
                backgroundColor: '#E0BAFF',
              }}
            />
          </View>
          <Text style={{ fontWeight: '700', fontSize: 12, color: '#F9EFFF' }}>
            {completed} / {total} resolved
          </Text>
        </View>
      )}
    </View>
  );
}

export function TournamentAction({
  icon,
  label,
  onPress,
  primary,
  disabled,
  stacked,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  stacked?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: stacked ? 62 : 48,
        alignItems: 'center',
        justifyContent: 'center',
        gap: stacked ? 5 : 7,
        backgroundColor: primary ? palette.accent : palette.card,
        borderColor: primary ? palette.accent : palette.cardBorder,
        borderWidth: 1,
        borderRadius: 16,
        opacity: disabled ? 0.5 : pressed ? 0.78 : 1,
        paddingHorizontal: stacked ? 4 : 10,
        paddingVertical: stacked ? 8 : 10,
        flexDirection: stacked ? 'column' : 'row',
      })}
    >
      <Ionicons name={icon} size={stacked ? 19 : 18} color={primary ? 'white' : palette.accent} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          fontSize: stacked ? 11.5 : 13,
          fontWeight: '700',
          color: primary ? 'white' : palette.ink,
          textAlign: 'center',
          flexShrink: 1,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function TournamentTabs<T extends string>({
  items,
  selected,
  select,
  bracket,
}: {
  items: readonly T[];
  selected: T;
  select: (t: T) => void;
  bracket?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: palette.divider }}>
      {items.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === item }}
          onPress={() => select(item)}
          style={{
            flex: 1,
            minHeight: 46,
            borderBottomWidth: 3,
            borderColor: selected === item ? palette.accent : 'transparent',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{ fontSize: 13, fontWeight: '700', color: selected === item ? palette.accent : palette.sub }}
          >
            {bracket && item === 'Fixtures' ? 'Bracket' : item}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function FixtureFilters<T extends string>({
  items,
  selected,
  select,
}: {
  items: readonly T[];
  selected: T;
  select: (item: T) => void;
}) {
  const { palette } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5 }}>
      {items.map((item) => (
        <Pressable
          key={item}
          accessibilityRole="button"
          accessibilityState={{ selected: selected === item }}
          onPress={() => select(item)}
          style={{
            minHeight: 44,
            minWidth: 42,
            flexGrow: 1,
            paddingHorizontal: 8,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 16,
            backgroundColor: selected === item ? palette.accent : palette.card,
          }}
        >
          <Text style={{ fontWeight: '700', fontSize: 12, color: selected === item ? 'white' : palette.ink }}>
            {item}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
