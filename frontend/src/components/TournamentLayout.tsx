import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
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
  event: Tournament;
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
    <LinearGradient
      colors={['#241435', '#44226D', '#7947AD']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 25, overflow: 'hidden', padding: 17, gap: 13 }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', right: 41, top: 54 }}>
        {[64, 100, 136, 172, 208].map((n) => (
          <View
            key={n}
            style={{
              position: 'absolute',
              top: -n / 2,
              left: -n / 2,
              borderRadius: n,
              width: n,
              height: n,
              borderWidth: 1,
              borderColor: '#F3D8FF29',
            }}
          />
        ))}
        <View
          style={{
            position: 'absolute',
            left: -28,
            top: -28,
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: '#FFFFFF16',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="trophy" size={30} color={champion ? '#FFDC87' : '#E6C9FF'} />
        </View>
      </View>
      <View style={{ gap: 6, paddingRight: 54 }}>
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
          style={{ fontSize: 22, letterSpacing: -0.5, fontFamily: 'PlusJakartaSans_800ExtraBold', color: 'white' }}
        >
          {event.name}
        </Text>
        <Text style={{ fontSize: 13, lineHeight: 18, color: '#F1E2FF' }}>
          {formatLabel(event.format)} · {event.teams.length} teams · {event.overs}{' '}
          {event.overs === 1 ? 'over' : 'overs'}
        </Text>
      </View>
      {champion && <Text style={{ color: '#FFE4A0', fontWeight: '700' }}>Champion · {champion.name}</Text>}
      {total > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ height: 6, borderRadius: 4, backgroundColor: '#FFFFFF30', flex: 1, overflow: 'hidden' }}>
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
    </LinearGradient>
  );
}

export function TournamentAction({
  icon,
  label,
  onPress,
  primary,
  disabled,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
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
        minHeight: 52,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: primary ? palette.accent : palette.card,
        borderRadius: 17,
        opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        padding: 8,
        flexDirection: 'row',
        flexWrap: 'wrap',
      })}
    >
      <Ionicons name={icon} size={18} color={primary ? 'white' : palette.accent} />
      <Text
        style={{
          fontSize: 13,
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
