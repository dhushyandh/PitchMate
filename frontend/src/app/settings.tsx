import { DangerButton, Divider, MenuCard, MenuIcon, MenuLink, SectionTitle } from '../components/AccountControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useRef, useState, type ComponentProps } from 'react';
import { Platform, Pressable, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Action, Back, Body, Loading, Screen, s } from '../components/ui';

import { useFeedback } from '../components/Feedback';
import { useCloud } from '../lib/cloud';
import { useData } from '../lib/data';
import { useTheme } from '../lib/theme';
import type { Preferences, ThemeMode } from '../lib/preferences';

type Icon = ComponentProps<typeof Ionicons>['name'];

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
    <View style={[s.row, { minHeight: 66, paddingVertical: 10 }]}>
      <MenuIcon icon={icon} tone={icon === 'trophy-outline' ? 'amber' : icon === 'phone-portrait-outline' ? 'teal' : 'violet'} />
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
      <MenuCard>
        <MenuLink icon="person-outline" label={name || 'Player profile'}
          detail={session?.user.email || 'Edit your local profile'} onPress={() => router.push('/player-editor')} />
      </MenuCard>

      <SectionTitle>Appearance</SectionTitle>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 9 }}>
        {themeOptions.map(({ value, label, icon }) => {
          const selected = p.theme === value;
          return (
            <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              accessibilityLabel={label} disabled={busy} onPress={() => void changeTheme(value)}
              style={({ pressed }) => ({
                flex: 1, gap: 8, alignItems: 'center', padding: 5, paddingBottom: 10, borderRadius: 19,
                borderWidth: 2, borderColor: selected ? palette.accent : palette.cardBorder,
                backgroundColor: palette.card, opacity: pressed ? 0.7 : 1,
              })}>
              <LinearGradient
                colors={value === 'light' ? ['#FFF2D9', '#FFC5AC'] : value === 'dark' ? ['#493979', '#191432'] : ['#DBC0FF', '#A684DE', '#423060', '#2C1D45']}
                locations={value === 'system' ? [0, 0.49, 0.5, 1] : [0, 1]}
                start={{x:0,y:0}} end={{x:1,y:1}}
                style={{height:52, width:'100%', alignItems:'center', justifyContent:'center', borderRadius:13}}>
                <Ionicons name={value === 'system' ? 'contrast' : icon} size={25} color={value === 'light' ? '#9F4D13' : 'white'} />
              </LinearGradient>
              <View style={[s.row, {gap: 4, justifyContent: 'center'}]}>
                {selected && <Ionicons name="checkmark-circle" size={15} color={palette.accent} />}
                <Text style={{fontSize:13, fontWeight:'700', flexShrink:1, color:selected ? palette.accent : palette.ink}}>{label}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <SectionTitle>Scoring</SectionTitle>
      <MenuCard>
        <ToggleRow
          icon="sparkles-outline"
          label="Scoring highlights"
          detail="Show boundaries, wickets and milestones"
          disabled={busy}
          value={p.scoringHighlights}
          onChange={(v) => void change('scoringHighlights', v)}
        />
        <Divider />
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
            <Divider />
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
      </MenuCard>
      <SectionTitle>Account & storage</SectionTitle>
      <MenuCard>
        <MenuLink icon="server-outline" tone="blue" label="Data & storage"
          detail={[count(data.matches.length, 'match'), count(data.teams.length, 'team'), count(data.tournaments.length, 'tournament')].join(' · ')}
          onPress={() => router.push('/data-info')} />
        <Divider />
        <MenuLink icon="cloud-outline" tone="teal" label="Cloud backup"
          detail={session && data.backup.enabled && data.backup.ownerId === session.user.id ? 'Automatic backup on' : 'Back up or restore your scores'}
          onPress={() => router.push('/backup')} />
        <Divider />
        <MenuLink icon="person-circle-outline" label={session ? 'View profile' : 'Profile & sign-in'} onPress={() => router.navigate('/(tabs)/profile')} />
      </MenuCard>

      <SectionTitle>Help & information</SectionTitle>
      <MenuCard>
        <MenuLink icon="chatbubbles-outline" tone="teal" label="Help & support" onPress={() => router.push('/support')} />
        <Divider />
        <MenuLink icon="compass-outline" tone="blue" label="Getting started" onPress={() => router.push('/onboarding')} />
        <Divider />
        <MenuLink icon="book-outline" tone="amber" label="Scoring guide" onPress={() => router.push('/help')} />
        <Divider />
        <MenuLink icon="information-circle-outline" label="About us" onPress={() => router.push('/about')} />
        <Divider />
        <MenuLink icon="cloud-download-outline" tone="blue" disabled={checkingUpdate}
          label={checkingUpdate ? 'Checking…' : 'Check for updates'}
          detail={'Version ' + (Constants.expoConfig?.version ?? 'Unknown')} onPress={() => void checkForUpdates()} />
      </MenuCard>

      <SectionTitle>Privacy & account</SectionTitle>
      <MenuCard>
        <MenuLink icon="lock-closed-outline" label="Privacy policy" onPress={() => router.push('/privacy')} />
        <Divider />
        <MenuLink icon="document-text-outline" tone="blue" label="Terms & conditions" onPress={() => router.push('/terms')} />
      </MenuCard>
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
      <DangerButton label="Delete your account" onPress={() => router.push('/delete-account')} />
    </Screen>
  );
}
