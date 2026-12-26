import { useEffect, useRef, useState } from 'react';
import { View, Pressable, Text } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { PlayerIdentity } from '../components/PlayerIdentity';
import { pickPlayerAvatar, renamePlayerAvatar, setPlayerAvatar, usePlayerAvatar } from '../lib/player-avatars';
import { useTheme } from '../lib/theme';
import { router } from 'expo-router';
import { battingHands, playerRoles, type CricketProfile, type PlayerPage } from '../../../shared/cricket/types';
import { api, ApiHttpError, useCloud } from '../lib/cloud';
import { useData } from '../lib/data';
import { Action, Back, Body, Card, Chip, Field, Heading, Loading, Screen } from '../components/ui';
import { useFeedback } from '../components/Feedback';

const BOWLING_STYLES = [
  'Right-arm fast',
  'Right-arm medium',
  'Right-arm off-spin',
  'Right-arm leg-spin',
  'Left-arm fast',
  'Left-arm medium',
  'Left-arm orthodox',
  'Left-arm chinaman',
] as const;

export default function PlayerEditor() {
  const { session } = useCloud();
  if (session) {
    return (
      <CloudEditor
        key={session.user.id}
        token={session.access_token}
        name={String(session.user.user_metadata?.full_name ?? session.user.user_metadata?.name ?? '')}
      />
    );
  }
  return <LocalEditor />;
}

function ProfileForm({
  initial,
  busy,
  note,
  onSave,
}: {
  initial: CricketProfile;
  busy: boolean;
  note: string;
  onSave: (profile: CricketProfile) => void;
}) {
  const [draft, setDraft] = useState<CricketProfile>(initial);
  const set = <K extends keyof CricketProfile>(k: K, v: CricketProfile[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const { palette } = useTheme();
  const { notify } = useFeedback();
  const [open, setOpen] = useState(false);
  const name = draft.displayName.trim();
  const uploadedPhoto = usePlayerAvatar(name || initial.displayName);
  const icons = ['cricket', 'baseball', 'lightning-bolt-outline', 'hand-back-left-outline'] as const;

  async function handlePickPhoto() {
    const targetName = name || initial.displayName.trim();
    if (!targetName) {
      notify({ title: 'Enter your name first', detail: 'Add a player name before uploading a photo.', tone: 'warning' });
      return;
    }
    const res = await pickPlayerAvatar();
    if (res.status === 'denied') {
      notify({ title: 'Photo access needed', detail: 'Allow gallery permission to upload your player photo.', tone: 'warning' });
      return;
    }
    if (res.status === 'picked') {
      await setPlayerAvatar(targetName, res.uri);
      notify({ title: 'Photo updated', detail: 'Visible across your scorecards, awards, and stats.', tone: 'success' });
    }
  }

  async function handleRemovePhoto() {
    const targetName = name || initial.displayName.trim();
    if (!targetName) return;
    await setPlayerAvatar(targetName, null);
    notify({ title: 'Photo removed', tone: 'info' });
  }

  async function handleSave() {
    if (initial.displayName.trim() && name && initial.displayName.trim().toLowerCase() !== name.toLowerCase()) {
      await renamePlayerAvatar(initial.displayName, name);
    }
    onSave(draft);
  }

  return (
    <Screen
      compact
      footer={
        <Action
          label={busy ? 'Saving…' : 'Save changes'}
          icon="checkmark-outline"
          disabled={busy || !name}
          onPress={() => void handleSave()}
        />
      }
    >
      <Back title="Edit profile" />
      <PlayerIdentity
        name={name}
        detail={[draft.role, draft.location.trim()].filter(Boolean).join(' · ')}
        onPressAvatar={() => void handlePickPhoto()}
        photoActions={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 2 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handlePickPhoto()}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 13,
                minHeight: 34,
                borderRadius: 17,
                backgroundColor: '#FFFFFF24',
                borderWidth: 1,
                borderColor: '#FFFFFF45',
                opacity: pressed ? 0.78 : 1,
              })}
            >
              <Ionicons name="camera-outline" size={14} color="#FFFFFF" />
              <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' }}>
                {uploadedPhoto ? 'Change photo' : 'Upload photo'}
              </Text>
            </Pressable>
            {!!uploadedPhoto && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Remove photo"
                onPress={() => void handleRemovePhoto()}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  paddingHorizontal: 12,
                  minHeight: 34,
                  borderRadius: 17,
                  backgroundColor: '#00000028',
                  borderWidth: 1,
                  borderColor: '#FFFFFF28',
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Ionicons name="trash-outline" size={13} color="#FCE7F3" />
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#FCE7F3' }}>Remove</Text>
              </Pressable>
            )}
          </View>
        }
      />
      <Card style={{ gap: 14 }}>
        <Field
          label="Player name"
          value={draft.displayName}
          maxLength={70}
          onChangeText={(v) => set('displayName', v)}
          placeholder="Your name"
          autoCapitalize="words"
        />
        {!name && <Body muted>Enter a player name to save your profile.</Body>}
        <Field
          label="Location (optional)"
          value={draft.location}
          maxLength={80}
          onChangeText={(v) => set('location', v)}
          placeholder="City or town"
          autoCapitalize="words"
        />
      </Card>
      <Heading>Playing role</Heading>
      <View style={{ flexDirection: 'row', gap: 9, flexWrap: 'wrap' }}>
        {playerRoles.map((role, i) => {
          const active = role === draft.role;
          return (
            <Pressable
              key={role}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              onPress={() => set('role', role)}
              style={{
                flexGrow: 1,
                flexBasis: '46%',
                minHeight: 54,
                borderRadius: 17,
                flexDirection: 'row',
                padding: 10,
                gap: 7,
                alignItems: 'center',
                borderWidth: 1.5,
                borderColor: active ? palette.accent : palette.cardBorder,
                backgroundColor: active ? palette.accentSoft : palette.card,
              }}
            >
              <MaterialCommunityIcons name={icons[i]} size={18} color={active ? palette.accent : palette.sub} />
              <Text
                style={{ flex: 1, fontWeight: '700', fontSize: 13, color: active ? palette.accent : palette.ink }}
              >
                {role}
              </Text>
              {active && <Ionicons name="checkmark-circle" color={palette.accent} size={17} />}
            </Pressable>
          );
        })}
      </View>
      <Heading>Batting hand</Heading>
      <View style={{ flexDirection: 'row', padding: 4, borderRadius: 18, backgroundColor: palette.card }}>
        {battingHands.map((hand) => {
          const active = hand === draft.battingHand;
          return (
            <Pressable
              key={hand}
              accessibilityRole="radio"
              accessibilityLabel={hand}
              accessibilityState={{ checked: active }}
              onPress={() => set('battingHand', hand)}
              style={{
                flex: 1,
                minHeight: 44,
                borderRadius: 15,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: active ? palette.accent : 'transparent',
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '700', color: active ? 'white' : palette.sub }}>
                {hand.split('-')[0]}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Card>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={{ flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44 }}
        >
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={{ fontWeight: '700', fontSize: 15, color: palette.ink }}>Bowling style</Text>
            <Text style={{ color: palette.sub, fontSize: 13 }}>
              {draft.bowlingStyle.trim() || 'Choose a style (optional)'}
            </Text>
          </View>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={palette.accent} />
        </Pressable>
        {open && (
          <>
            <View style={{ flexDirection: 'row', gap: 7, flexWrap: 'wrap' }}>
              {BOWLING_STYLES.map((x) => {
                const active = draft.bowlingStyle.trim().toLowerCase() === x.toLowerCase();
                return (
                  <Chip key={x} label={x} selected={active} onPress={() => set('bowlingStyle', active ? '' : x)} />
                );
              })}
            </View>
            <Field
              label="Or enter your own"
              value={draft.bowlingStyle}
              maxLength={70}
              onChangeText={(v) => set('bowlingStyle', v)}
              placeholder="e.g. Right-arm medium-fast"
            />
            {!!draft.bowlingStyle && (
              <Action secondary label="Clear style" onPress={() => set('bowlingStyle', '')} />
            )}
          </>
        )}
      </Card>
      <Body muted>{note}</Body>
    </Screen>
  );
}

function LocalEditor() {
  const { data, commit, ready } = useData();
  const { notify } = useFeedback();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  if (!ready) return <Loading />;
  const initial: CricketProfile = data.localProfile ?? {
    displayName: data.name.slice(0, 70),
    role: 'All-rounder',
    battingHand: 'Not set',
    bowlingStyle: '',
    location: '',
  };
  async function save(draft: CricketProfile) {
    if (lock.current) return;
    const clean: CricketProfile = {
      displayName: draft.displayName.trim(),
      role: draft.role,
      battingHand: draft.battingHand,
      bowlingStyle: draft.bowlingStyle.trim(),
      location: draft.location.trim(),
    };
    if (!clean.displayName) {
      notify({ title: 'Enter your cricket name', tone: 'warning' });
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      await commit((d) => ({ ...d, name: clean.displayName, localProfile: clean }));
      notify({ title: 'Local profile saved', detail: 'Stored on this device.', tone: 'success' });
      router.back();
    } catch {
      notify({ title: 'Profile not saved', detail: 'Check your device storage and try again.', tone: 'error' });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <ProfileForm
      initial={initial}
      busy={busy}
      note="Your local profile is saved on this device. Sign in with Google anytime to build a verified cloud record."
      onSave={(draft) => void save(draft)}
    />
  );
}

function CloudEditor({ token, name }: { token: string; name: string }) {
  const { notify } = useFeedback();
  const [initial, setInitial] = useState<CricketProfile | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    void attempt;
    void api<PlayerPage>('/cricket/profile', { token })
      .then((p) => {
        if (active)
          setInitial(
            p.profile ?? {
              displayName: name.slice(0, 70),
              role: 'All-rounder',
              battingHand: 'Not set',
              bowlingStyle: '',
              location: '',
            }
          );
      })
      .catch((e) => {
        if (active)
          setError(
            e instanceof ApiHttpError && e.status === 401
              ? 'Sign in again to edit your profile.'
              : 'Couldn’t load your profile. Check your connection and try again.'
          );
      });
    return () => {
      active = false;
    };
  }, [token, name, attempt]);
  if (error)
    return (
      <Screen>
        <Back title="Edit profile" />
        <Body>{error}</Body>
        <Action
          label="Retry"
          onPress={() => {
            setError('');
            retry((n) => n + 1);
          }}
        />
      </Screen>
    );
  if (!initial) return <Loading />;
  async function save(draft: CricketProfile) {
    if (lock.current) return;
    if (!draft.displayName.trim()) {
      notify({ title: 'Enter your cricket name', tone: 'warning' });
      return;
    }
    lock.current = true;
    setBusy(true);
    try {
      await api<CricketProfile>('/cricket/profile', { token, method: 'PUT', body: draft });
      notify({ title: 'Cricket profile saved', tone: 'success' });
      router.back();
    } catch (e) {
      notify({
        title: 'Profile not saved',
        detail:
          e instanceof ApiHttpError && e.status === 401
            ? 'Sign in again to save changes.'
            : 'Check your details and connection, then try again.',
        tone: 'error',
      });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <ProfileForm
      initial={initial}
      busy={busy}
      note="Career statistics are calculated from verified scorecards and cannot be edited manually."
      onSave={(draft) => void save(draft)}
    />
  );
}
