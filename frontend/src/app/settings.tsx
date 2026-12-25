import { PlayerIdentity } from '../components/PlayerIdentity';
import { useRef, useState, type ComponentProps } from 'react';
import { Platform, Pressable, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Action, Back, Body, Card, Heading, Loading, Screen, s } from '../components/ui';

import { useFeedback } from '../components/Feedback';
import { useCloud } from '../lib/cloud';
import { useData } from '../lib/data';
import { useTheme } from '../lib/theme';
import type { Preferences, ThemeMode } from '../lib/preferences';

type Icon = ComponentProps<typeof Ionicons>['name'];

function Leading({ icon }: { icon: Icon }) {
  const { palette } = useTheme();
  return (
    <View
      style={{
        width: 34,
        height: 34,
        borderRadius: 12,
        backgroundColor: palette.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon} color={palette.accent} size={18} />
    </View>
  );
}

function ToggleRow({
  icon,
  label,
  detail,
  value,
  disabled,
  onChange,
}: {
  icon: Icon;
  label: string;
  detail: string;
  value: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  const { palette } = useTheme();
  return (
    <View style={[s.row, { minHeight: 54 }]}>
      <Leading icon={icon} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[s.label, { color: palette.ink }]}>{label}</Text>
        {detail && <Text style={{ fontSize: 12, lineHeight: 17, color: palette.sub }}>{detail}</Text>}
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={detail}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: palette.divider, true: palette.accent }}
        thumbColor="#FFF"
      />
    </View>
  );
}

function LinkRow({
  icon,
  label,
  detail,
  onPress,
}: {
  icon: Icon;
  label: string;
  detail?: string;
  onPress: () => void;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.row, { minHeight: 46, opacity: pressed ? 0.65 : 1 }]}
    >
      <Leading icon={icon} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[s.label, { color: palette.ink }]}>{label}</Text>
        <Text style={{ color: palette.sub, fontSize: 12, lineHeight: 17 }}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={palette.sub} />
    </Pressable>
  );
}

function Line() {
  const { palette } = useTheme();
  return <View style={{ height: 1, backgroundColor: palette.divider }} />;
}

const themeOptions: { value: ThemeMode; label: string; icon: Icon }[] = [
  { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Light', icon: 'sunny-outline' },
  { value: 'dark', label: 'Dark', icon: 'moon-outline' },
];

export default function Settings() {
  const { data, ready, error, commit } = useData();
  const { session, signOut } = useCloud();
  const { notify } = useFeedback();
  const { palette } = useTheme();
  const [busy, setBusy] = useState(false),
    [checkingUpdate, setCheckingUpdate] = useState(false),
    [confirm, setConfirm] = useState(false);
  const lock = useRef(false);

  async function checkForUpdates() {
    if (checkingUpdate) return;
    if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) {
      notify({
        title: 'Up to date',
        detail: 'Over-the-air updates run in installed preview and production APKs.',
        tone: 'info',
        icon: 'cloud-done-outline',
      });
      return;
    }
    setCheckingUpdate(true);
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        notify({
          title: 'You are up to date',
          detail: `Pitchmate v${Constants.expoConfig?.version ?? ''} is the latest version.`,
          tone: 'success',
          icon: 'checkmark-circle-outline',
        });
        return;
      }
      notify({
        title: 'Downloading update…',
        detail: 'Fetching the latest improvements in the background.',
        tone: 'info',
        icon: 'cloud-download-outline',
      });
      await Updates.fetchUpdateAsync();
      notify({
        title: 'Update ready',
        detail: 'Restart Pitchmate to apply the update.',
        tone: 'success',
        icon: 'refresh-circle-outline',
        action: { label: 'Restart', onPress: () => void Updates.reloadAsync() },
      });
    } catch {
      notify({
        title: 'Update check failed',
        detail: 'Check your internet connection and try again.',
        tone: 'warning',
        icon: 'cloud-offline-outline',
      });
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function change(key: Exclude<keyof Preferences, 'welcomeSeen' | 'theme'>, value: boolean) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await commit((d) => ({ ...d, preferences: { ...d.preferences, [key]: value } }));
    } catch {
      notify({ title: 'Setting not saved', detail: 'Try again.', tone: 'error' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function changeTheme(theme: ThemeMode) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await commit((d) => ({ ...d, preferences: { ...d.preferences, theme } }));
    } catch {
      notify({ title: 'Theme not saved', detail: 'Try again.', tone: 'error' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function leave() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await signOut();
      setConfirm(false);
      notify({ title: 'Signed out', detail: 'Your local scorecards are still available.', tone: 'success' });
    } catch (e) {
      notify({ title: 'Sign out failed', detail: e instanceof Error ? e.message : 'Try again.', tone: 'error' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (error)
    return (
      <Screen>
        <Back title="Settings" />
        <Body>{error}</Body>
      </Screen>
    );
  if (!ready) return <Loading />;
  const p = data.preferences;

  const count = (n: number, label: string) => n + ' ' + label + (n === 1 ? '' : label === 'match' ? 'es' : 's');
  const identity = session?.user.user_metadata;
  const name = session
    ? String(identity?.full_name || identity?.name || session.user.email || 'Google account')
    : data.localProfile?.displayName || data.name;
  return (
    <Screen compact>
      <Back title="Settings" />
      <PlayerIdentity
        name={name}
        detail={session ? session.user.email || 'Connected with Google' : 'Local profile · On this device'}
        action={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
            onPress={() => router.push('/player-editor')}
            style={{
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: '#FFFFFF25',
              borderRadius: 22,
            }}
          >
            <Ionicons name="pencil-outline" size={20} color="white" />
          </Pressable>
        }
      />
      <Heading>Appearance</Heading>
      <View style={{ flexDirection: 'row', gap: 9 }}>
        {themeOptions.map((opt) => {
          const selected = p.theme === opt.value;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={opt.label}
              disabled={busy}
              onPress={() => void changeTheme(opt.value)}
              style={{
                flex: 1,
                gap: 9,
                borderWidth: 2,
                borderColor: selected ? palette.accent : palette.cardBorder,
                backgroundColor: palette.card,
                padding: 8,
                borderRadius: 20,
              }}
            >
              <View style={{ height: 56, borderRadius: 12, overflow: 'hidden', flexDirection: 'row' }}>
                {(opt.value === 'system' ? [false, true] : [opt.value === 'dark']).map((dark, i) => (
                  <View
                    key={i}
                    style={{ flex: 1, overflow: 'hidden', backgroundColor: dark ? '#261935' : '#F2E7FC' }}
                  >
                    <View
                      style={{
                        position: 'absolute',
                        top: 8,
                        left: i ? '-100%' : 0,
                        width: opt.value === 'system' ? '200%' : '100%',
                        paddingHorizontal: 8,
                        gap: 5,
                      }}
                    >
                      <View
                        style={{
                          backgroundColor: dark ? '#C39AF8' : '#713BAE',
                          width: '52%',
                          borderRadius: 4,
                          height: 5,
                        }}
                      />
                      <View
                        style={{ height: 15, borderRadius: 5, backgroundColor: dark ? '#624481' : '#D9BBF7' }}
                      />
                      <View style={{ height: 9, borderRadius: 4, backgroundColor: dark ? '#463455' : 'white' }} />
                    </View>
                  </View>
                ))}
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  paddingBottom: 3,
                }}
              >
                <Ionicons
                  name={selected ? 'checkmark-circle' : opt.icon}
                  color={selected ? palette.accent : palette.sub}
                  size={16}
                />
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '700',
                    flexShrink: 1,
                    color: selected ? palette.accent : palette.ink,
                  }}
                >
                  {opt.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Heading>Scoring</Heading>
      <Card style={{ gap: 10 }}>
        <ToggleRow
          icon="sparkles-outline"
          label="Scoring highlights"
          detail="Boundaries, milestones, wickets and over summaries"
          disabled={busy}
          value={p.scoringHighlights}
          onChange={(v) => void change('scoringHighlights', v)}
        />
        <Line />
        <ToggleRow
          icon="trophy-outline"
          label="Victory screen"
          detail="Celebrate when a live match ends"
          disabled={busy}
          value={p.autoCelebrations}
          onChange={(v) => void change('autoCelebrations', v)}
        />
        {Platform.OS === 'android' && (
          <>
            <Line />
            <ToggleRow
              icon="phone-portrait-outline"
              label="Vibrate on score"
              detail="A short pulse after each saved ball"
              disabled={busy}
              value={p.scoringVibration}
              onChange={(v) => void change('scoringVibration', v)}
            />
          </>
        )}
      </Card>
      <Heading>Account & storage</Heading>
      <Card style={{ gap: 9 }}>
        <LinkRow
          icon="person-outline"
          label={session ? 'Player profile' : 'Profile & sign-in'}
          onPress={() => router.navigate('/(tabs)/profile')}
        />
        <Line />
        <LinkRow
          icon="cloud-outline"
          label="Cloud backup"
          detail={
            session && data.backup.enabled && data.backup.ownerId === session.user.id
              ? 'Backup enabled'
              : 'Back up or restore your scores'
          }
          onPress={() => router.push('/backup')}
        />
        <Line />
        <LinkRow
          icon="server-outline"
          label="On this device"
          detail={[
            count(data.matches.length, 'match'),
            count(data.teams.length, 'squad'),
            count(data.tournaments.length, 'tournament'),
          ].join(' · ')}
          onPress={() => router.push('/data-info')}
        />
      </Card>
      <Heading>Help & information</Heading>
      <Card style={{ gap: 7 }}>
        <LinkRow icon="chatbubbles-outline" label="Help & support" onPress={() => router.push('/support')} />
        <Line />
        <LinkRow icon="book-outline" label="Getting started" onPress={() => router.push('/onboarding')} />
        <Line />
        <LinkRow icon="help-circle-outline" label="Scoring guide" onPress={() => router.push('/help')} />
        <Line />
        <LinkRow icon="information-circle-outline" label="About us" onPress={() => router.push('/about')} />
        <Line />
        <LinkRow
          icon="cloud-download-outline"
          label={checkingUpdate ? 'Checking…' : 'Check for updates'}
          detail={'Version ' + (Constants.expoConfig?.version ?? 'Unknown')}
          onPress={() => void checkForUpdates()}
        />
      </Card>
      <Heading>Privacy & account controls</Heading>
      <Card style={{ gap: 7 }}>
        <LinkRow icon="lock-closed-outline" label="Privacy policy" onPress={() => router.push('/privacy')} />
        <Line />
        <LinkRow icon="document-text-outline" label="Terms & conditions" onPress={() => router.push('/terms')} />
        <Line />
        <LinkRow icon="trash-outline" label="Delete account" onPress={() => router.push('/delete-account')} />
        {session ? (
          <>
            {confirm ? (
              <>
                <Body>Sign out of your Google account? Local matches and teams will stay on this device.</Body>
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Action label="Cancel" secondary disabled={busy} onPress={() => setConfirm(false)} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Action
                      label={busy ? 'Signing out…' : 'Sign out'}
                      disabled={busy}
                      onPress={() => void leave()}
                    />
                  </View>
                </View>
              </>
            ) : (
              <Action label="Sign out" icon="log-out-outline" secondary onPress={() => setConfirm(true)} />
            )}
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
