import { useState } from 'react';
import { Text, Share, Platform, View, Switch } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Sections, EmailSupport } from '../components/Info';
import { Kicker, Panel } from '../components/Highlights';
import { Action, Back, Body, Card, Field, Heading, Screen, Chip } from '../components/ui';
import { useFeedback } from '../components/Feedback';
import { useTheme } from '../lib/theme';
const topics: [string, string][] = [
  [
    'Can I score offline?',
    'Yes. Create a local match before play. For shared matches, reconnect and retry the pending update before scoring the next ball.',
  ],
  [
    'How do I correct a delivery?',
    'Select Undo on the scoring screen and confirm. Shared matches restrict undo after handover or result confirmation.',
  ],
  [
    'Where are my scores?',
    'Open Matches on the original device. For cloud records, sign in with the same account and check Cloud backup. Avoid clearing storage while troubleshooting.',
  ],
  [
    'How do I change team roles?',
    'Open Teams and select a squad. Tap C for captain or WK for wicketkeeper. Save local changes. Only the creator can edit a registered squad.',
  ],
  [
    'How do I fix Google sign-in?',
    'Check your connection, open Settings and check for updates. If the button stays disabled, include the app version and update ID from About us in your report. Keep your app data intact.',
  ],
  [
    'How do I join a tournament?',
    'Find the competition in Discover. A registered team owner can apply during open registration with 11 to 15 players. The organiser reviews the entry.',
  ],
  [
    'How do I request a data change?',
    'Email PitchMate support below. Describe the change without sending passwords, access codes or match invitations.',
  ],
];
export default function Support() {
  const { palette } = useTheme(),
    { notify } = useFeedback();
  const [query, search] = useState(''),
    [topic, choose] = useState('Scoring'),
    [issue, describe] = useState(''),
    [include, toggle] = useState(false);
  const found = topics.filter((row) => row.join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  const diagnostics = [
    'PitchMate ' + (Constants.expoConfig?.version ?? 'development'),
    Platform.OS + ' ' + Platform.Version,
    'Channel ' + (Updates.channel || 'local'),
    'Runtime ' + (Updates.runtimeVersion || 'local'),
    'Update ' + (Updates.updateId ?? 'built in / local'),
  ].join(' · ');
  const report = issue.trim() + (include ? '\n\n' + diagnostics : '');
  return (
    <Screen compact>
      <Back title="Help & support" />
      <Panel>
        <Kicker>MATCH DAY HELP</Kicker>
        <Text style={{ fontSize: 25, fontWeight: '800', color: 'white' }}>How can we help?</Text>
        <Text style={{ color: '#E9DDFB', fontSize: 15, lineHeight: 22 }}>
          If scores are missing, keep the app installed and avoid clearing storage.
        </Text>
      </Panel>
      <Field
        label="Search help"
        placeholder="Scoring, teams, backups…"
        value={query}
        onChangeText={search}
        onClear={() => search('')}
      />
      {found.length ? (
        <Sections sections={found} />
      ) : (
        <Body muted>No matching answers. Send us your question below.</Body>
      )}
      <Action label="Open scoring guide" secondary icon="book-outline" onPress={() => router.push('/help')} />
      <Card>
        <Heading>Contact PitchMate</Heading>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          {['Scoring', 'Backup', 'Account', 'Tournaments', 'Privacy', 'Report abuse', 'Feedback'].map((t) => (
            <Chip key={t} label={t} selected={topic === t} onPress={() => choose(t)} />
          ))}
        </View>
        <Field
          label="Message"
          value={issue}
          multiline
          maxLength={1000}
          onChangeText={describe}
          placeholder="What happened? What did you expect?"
          style={{ minHeight: 105, textAlignVertical: 'top' }}
        />
        <Body muted>Leave out passwords, sign-in codes, player details and invitation links.</Body>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ flex: 1, fontWeight: '700', color: palette.ink }}>
            Include app and device details
          </Text>
          <Switch
            accessibilityLabel="Include app and device details"
            value={include}
            onValueChange={toggle}
          />
        </View>
        {include && (
          <Text selectable style={{ color: palette.sub, fontSize: 13 }}>
            {diagnostics}
          </Text>
        )}
        <Body muted>
          Review the email before sending. No scorecards or account details are attached automatically.
        </Body>
        <EmailSupport label="Open email draft" subject={'PitchMate · ' + topic} body={report} />
        {issue.trim().length > 0 && (
          <Action
            label="Share report"
            secondary
            onPress={() =>
              void Share.share({ message: report }).catch(() =>
                notify({ title: 'Copy your message instead', tone: 'info' }),
              )
            }
          />
        )}
      </Card>
      <Action secondary label="Account deletion" onPress={() => router.push('/delete-account')} />
    </Screen>
  );
}
