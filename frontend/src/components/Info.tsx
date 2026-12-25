import { useState } from 'react';
import { Pressable, Text, View, Linking } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Back, Body, Card, Screen, Action, s } from './ui';
import { Kicker, Panel } from './Highlights';
import { useTheme } from '../lib/theme';
import { useFeedback } from './Feedback';
import { effectiveDate, supportEmail } from '../../../shared/policies';

export function Sections({ sections }: { sections: [string, string][] }) {
  const { palette } = useTheme();
  const [expanded, setExpanded] = useState<string[]>([]);
  return (
    <Card style={{ gap: 0, paddingVertical: 4 }}>
      {sections.map(([title, body], i) => {
        const open = expanded.includes(title);
        return (
          <View key={title} style={{ borderTopWidth: i ? 1 : 0, borderColor: palette.divider }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              onPress={() =>
                setExpanded((prev) =>
                  prev.includes(title) ? prev.filter((v) => v !== title) : [...prev, title],
                )
              }
              style={[s.row, { minHeight: 54, paddingVertical: 8 }]}
            >
              <Text style={[s.label, { flex: 1, color: open ? palette.accent : palette.ink }]}>{title}</Text>
              <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={palette.sub} />
            </Pressable>
            {open && (
              <View style={{ paddingBottom: 16 }}>
                <Body muted>{body}</Body>
              </View>
            )}
          </View>
        );
      })}
    </Card>
  );
}
export function EmailSupport({
  subject = 'PitchMate support',
  body = '',
  label = 'Email support',
}: {
  subject?: string;
  body?: string;
  label?: string;
}) {
  const { notify } = useFeedback(),
    { palette } = useTheme();
  return (
    <View style={{ gap: 10 }}>
      <Action
        label={label}
        icon="mail-outline"
        onPress={() =>
          void Linking.openURL(
            'mailto:' +
              supportEmail +
              '?subject=' +
              encodeURIComponent(subject) +
              '&body=' +
              encodeURIComponent(body),
          ).catch(() =>
            notify({ title: 'Copy the email address below', detail: 'No email app opened.', tone: 'info' }),
          )
        }
      />
      <Text selectable style={{ textAlign: 'center', color: palette.sub, fontSize: 12 }}>
        {supportEmail}
      </Text>
    </View>
  );
}
export function Info({
  title,
  intro,
  sections,
}: {
  title: string;
  intro: string;
  sections: [string, string][];
}) {
  return (
    <Screen compact>
      <Back title={title} />
      <Panel>
        <Kicker>PITCHMATE / {effectiveDate}</Kicker>
        <Text style={{ color: 'white', fontSize: 21, fontWeight: '700', lineHeight: 29 }}>{intro}</Text>
      </Panel>
      <Sections sections={sections} />
      <Action
        label="Account deletion"
        secondary
        icon="person-remove-outline"
        onPress={() => router.push('/delete-account')}
      />
      <EmailSupport subject={'PitchMate · ' + title} />
    </Screen>
  );
}
