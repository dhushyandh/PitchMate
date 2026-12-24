import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { statusLabel, type NextActionHint, type TournamentStatus } from '../../../shared/tournament/lifecycle';
import type { AwardSuggestion } from '../../../shared/tournament/awards';
import { useTheme } from '../lib/theme';

export function StatusBadge({ status }: { status: TournamentStatus }) {
  const { palette, isDark } = useTheme();
  const tone =
    status === 'LIVE'
      ? { bg: isDark ? '#163526' : '#E0F5EA', fg: palette.green, dot: true }
      : status === 'COMPLETED'
        ? { bg: isDark ? '#1E342B' : '#E2F2EA', fg: palette.green, dot: false }
        : status === 'CANCELLED'
          ? { bg: isDark ? '#3F1D2C' : '#FCE4EA', fg: palette.pink, dot: false }
          : status === 'PAUSED'
            ? { bg: isDark ? '#3F3019' : '#FBF0D9', fg: isDark ? '#F5C469' : '#B26A0E', dot: false }
            : { bg: palette.accentSoft, fg: palette.accent, dot: false };

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 12,
        backgroundColor: tone.bg,
      }}
    >
      {tone.dot && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tone.fg }} />}
      <Text style={{ fontSize: 11, fontWeight: '800', color: tone.fg }}>{statusLabel(status)}</Text>
    </View>
  );
}

export function NextActionCard({
  hint,
  onPress,
}: {
  hint: NextActionHint;
  onPress: () => void;
}) {
  const { palette, isDark } = useTheme();
  return (
    <View
      style={{
        borderRadius: 20,
        borderWidth: 1,
        borderColor: isDark ? '#463060' : '#DFCEF4',
        backgroundColor: isDark ? '#241836' : '#FBF6FF',
        padding: 14,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 11,
            backgroundColor: palette.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="sparkles-outline" size={18} color={palette.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 10.5, fontWeight: '800', letterSpacing: 0.8, color: palette.accent }}>
            NEXT STEP
          </Text>
          <Text style={{ fontSize: 14.5, fontWeight: '800', color: palette.ink }}>{hint.title}</Text>
          <Text style={{ fontSize: 12.5, lineHeight: 18, color: palette.sub }}>{hint.detail}</Text>
        </View>
      </View>
      {hint.target !== 'none' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hint.actionLabel}
          onPress={onPress}
          style={({ pressed }) => ({
            minHeight: 44,
            borderRadius: 14,
            backgroundColor: palette.accent,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            opacity: pressed ? 0.82 : 1,
          })}
        >
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' }}>{hint.actionLabel}</Text>
          <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
        </Pressable>
      )}
    </View>
  );
}

const AWARD_ICONS: Record<AwardSuggestion['id'], keyof typeof Ionicons.glyphMap> = {
  'orange-cap': 'flame-outline',
  'purple-cap': 'flash-outline',
  'most-sixes': 'rocket-outline',
  'best-strike-rate': 'speedometer-outline',
  'best-economy': 'shield-checkmark-outline',
  'player-of-tournament': 'trophy-outline',
};

export function AwardCard({ award }: { award: AwardSuggestion }) {
  const { palette, isDark } = useTheme();
  const isMvp = award.id === 'player-of-tournament';
  return (
    <View
      style={{
        borderRadius: 20,
        borderWidth: 1,
        borderColor: isMvp ? palette.accent : palette.cardBorder,
        backgroundColor: isMvp ? (isDark ? '#2B1B42' : '#F4EBFF') : palette.card,
        padding: 14,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11 }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: 14,
            backgroundColor: isMvp ? palette.accent : palette.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons
            name={AWARD_ICONS[award.id]}
            size={21}
            color={isMvp ? '#FFFFFF' : palette.accent}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 14.5, fontWeight: '800', color: palette.ink }}>{award.title}</Text>
          <Text style={{ fontSize: 11.5, color: palette.sub }}>{award.criteria}</Text>
        </View>
        {award.winner && (
          <View
            style={{
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 12,
              backgroundColor: palette.accentSoft,
            }}
          >
            <Text style={{ fontSize: 12.5, fontWeight: '800', color: palette.accent }}>
              {award.winner.valueLabel}
            </Text>
          </View>
        )}
      </View>
      {award.winner ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: palette.divider,
            paddingTop: 9,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: palette.ink }} numberOfLines={1}>
              {award.winner.name}
            </Text>
            <Text style={{ fontSize: 12, color: palette.sub }} numberOfLines={1}>
              {award.winner.teamName}
            </Text>
          </View>
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: palette.sub }}>
            {award.winner.detailLabel}
            {award.tiedCount > 1 ? ` · Tied (${award.tiedCount})` : ''}
          </Text>
        </View>
      ) : (
        <Text style={{ fontSize: 12, color: palette.sub, fontStyle: 'italic' }}>
          No eligible player yet based on recorded scorecards.
        </Text>
      )}
    </View>
  );
}
