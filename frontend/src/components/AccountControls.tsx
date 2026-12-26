import type { ComponentProps, ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../lib/theme';
import { Card, s } from './ui';

type Icon = ComponentProps<typeof Ionicons>['name'];
const tones = {
  violet: ['#EEE2FF', '#6939AC', '#3D285E', '#D4AEFF'],
  teal: ['#D8F4EC', '#116B5A', '#173D39', '#76E0C4'],
  amber: ['#FFEDD4', '#935204', '#422F22', '#FFD29A'],
  blue: ['#DFECFF', '#315DA7', '#233452', '#A0C8FF'],
  rose: ['#FDE4EB', '#A32E53', '#4D2036', '#FFAFCA'],
} as const;
type Tone = keyof typeof tones;

export function MenuIcon({ icon, tone = 'violet' }: { icon: Icon; tone?: Tone }) {
  const { isDark } = useTheme();
  const colors = tones[tone];
  return (
    <View style={{ width: 36, height: 36, borderRadius: 13, backgroundColor: colors[isDark ? 2 : 0],
      alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} color={colors[isDark ? 3 : 1]} size={19} />
    </View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const { palette } = useTheme();
  return <Text accessibilityRole="header" style={{ fontSize: 16, letterSpacing: -0.3,
    fontFamily: 'PlusJakartaSans_800ExtraBold', color: palette.ink, marginTop: 6, marginLeft: 4 }}>{children}</Text>;
}

export function MenuCard({ children }: { children: ReactNode }) {
  return <Card style={{ paddingHorizontal: 15, paddingVertical: 5, borderRadius: 23, gap: 0 }}>{children}</Card>;
}

export function Divider() {
  const { palette } = useTheme();
  return <View style={{ height: 1, marginLeft: 48, backgroundColor: palette.divider }} />;
}

export function MenuLink({ icon, tone, label, detail, onPress, disabled }: {
  icon: Icon; tone?: Tone; label: string; detail?: string; onPress: () => void; disabled?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.row, { minHeight: 58, paddingVertical: 10, opacity: pressed || disabled ? 0.6 : 1 }]}>
      <MenuIcon icon={icon} tone={tone} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[s.label, { color: palette.ink }]}>{label}</Text>
        {!!detail && <Text style={{ fontSize: 12, lineHeight: 17, color: palette.sub }}>{detail}</Text>}
      </View>
      <Ionicons name="chevron-forward" size={17} color={palette.sub} />
    </Pressable>
  );
}

export function DangerButton({ label, onPress, disabled, confirm, icon = 'trash-outline' }: {
  label: string; onPress: () => void; disabled?: boolean; confirm?: boolean; icon?: Icon;
}) {
  const { isDark } = useTheme();
  const color = confirm ? '#FFFFFF' : isDark ? '#FFB3C3' : '#A21E42';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      accessibilityState={{ disabled: !!disabled }} onPress={onPress}
      style={({ pressed }) => [s.row, { minHeight: 52, padding: 12, justifyContent: 'center',
        borderWidth: 1, borderRadius: 18, borderColor: confirm ? '#A21E42' : isDark ? '#71354F' : '#F1C5D1',
        backgroundColor: confirm ? '#AA2149' : isDark ? '#381A2B' : '#FFF2F5', opacity: disabled ? 0.55 : pressed ? 0.75 : 1 }]}>
      <Ionicons name={icon} color={color} size={19} />
      <Text style={{ color, flexShrink: 1, textAlign: 'center', fontWeight: '700', fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}
