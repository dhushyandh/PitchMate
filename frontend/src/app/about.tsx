import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Back, Body, Heading, Card, Screen, Action } from '../components/ui';
import { Panel, Kicker } from '../components/Highlights';
import { reportingEnabled } from '../lib/monitoring';
import { useTheme } from '../lib/theme';

export default function About() {
  const { palette } = useTheme();
  return (
    <Screen compact>
      <Back title="About us" />
      <Panel>
        <Kicker>OUR SCOREBOOK</Kicker>
        <Text
          style={{
            fontSize: 34,
            letterSpacing: -1.2,
            color: 'white',
            fontFamily: 'PlusJakartaSans_800ExtraBold',
          }}
        >
          PitchMate.
        </Text>
        <Text style={{ color: '#F2E8FF', fontSize: 16, lineHeight: 24 }}>
          For the teammate keeping score on a Sunday morning and the organiser running an entire league.
        </Text>
      </Panel>
      <Card>
        <Heading>Why we built PitchMate</Heading>
        <Body muted>
          A patchy connection shouldn’t cost you a scorecard. Score local matches offline, follow partnerships
          ball by ball and keep your cricket history in one place.
        </Body>
        <Body muted>
          When you play together online, hand over scoring, register squads and share results with the people
          following your team.
        </Body>
      </Card>
      <Card>
        <Heading>App details</Heading>
        {[
          ['Version', Constants.expoConfig?.version ?? 'Development'],
          ['Channel', Updates.channel || 'Local'],
          ['Runtime', Updates.runtimeVersion || 'Local'],
          ['Update', Updates.updateId?.slice(0, 8) ?? (Updates.isEmbeddedLaunch ? 'Built in' : 'Local')],
          ['Crash reporting', reportingEnabled ? 'On' : 'Off'],
        ].map(([label, value]) => (
          <View key={label} style={{ flexDirection: 'row', gap: 8 }}>
            <Text style={{ flex: 1, color: palette.sub }}>{label}</Text>
            <Text selectable style={{ flex: 1, textAlign: 'right', color: palette.ink, fontWeight: '700' }}>
              {value}
            </Text>
          </View>
        ))}
      </Card>
      <Action label="Help & support" onPress={() => router.push('/support')} />
      <Action secondary label="Privacy policy" onPress={() => router.push('/privacy')} />
      <Action secondary label="Terms & conditions" onPress={() => router.push('/terms')} />
    </Screen>
  );
}
