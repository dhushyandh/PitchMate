import { useMemo, useRef, useState } from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { Back, Action, Body, Card, Heading, Loading, Screen, s } from '../components/ui';
import { DangerButton, MenuCard, MenuIcon, MenuLink, SectionTitle } from '../components/AccountControls';
import { Sections } from '../components/Info';
import { useFeedback } from '../components/Feedback';
import { useTheme } from '../lib/theme';
import { useBackup } from '../lib/backup';
import { useData } from '../lib/data';
import { clearRecords } from '../lib/clear-records';
import { draftFor } from '../lib/tournament-access';

export default function DataInfo() {
  const { actor } = useData();
  return <DeviceRecords key={actor === undefined ? 'loading' : actor ?? 'guest'} />;
}

function DeviceRecords() {
  const { data, actor, ready, error, recoveryCount } = useData();
  const { clearDevice, status } = useBackup();
  const { palette, isDark } = useTheme();
  const { notify } = useFeedback();
  const [review, setReview] = useState<typeof data | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const locked = !!data.backup.ownerId && data.backup.ownerId !== actor;
  const remaining = useMemo(() => locked || actor === undefined ? data : clearRecords(data, actor), [actor, data, locked]);
  const matchCount = data.matches.length - remaining.matches.length;
  const tournamentCount = data.tournaments.length - remaining.tournaments.length;
  const hasRecords = !!(matchCount || tournamentCount || data.teams.length || data.localPlayers?.length ||
    data.removedSquads?.length || data.name || data.localProfile || data.playerLinks.length || draftFor(data, actor));
  const disabled = locked || !hasRecords || busy || actor === undefined || status === 'syncing';

  async function clear() {
    if (disabled || lock.current || !review) return;
    lock.current = true;
    setBusy(true);
    try {
      await clearDevice(review);
      notify({ title: 'Local records cleared', detail: 'Your online records are unchanged.', tone: 'success' });
    } catch (cause) {
      notify({ title: 'Could not clear data', detail: cause instanceof Error ? cause.message : 'Try again.', tone: 'error' });
    } finally {
      lock.current = false;
      setBusy(false);
      setReview(null);
    }
  }

  if (error) return <Screen><Back title="Data & storage" /><Body>{error}</Body></Screen>;
  if (!ready) return <Loading />;
  const counts = [
    ['Matches', data.matches.length], ['Teams', data.teams.length], ['Tournaments', data.tournaments.length],
  ] as const;
  const backupOn = !locked && data.backup.enabled;
  return (
    <Screen compact>
      <Back title="Data & storage" />
      <LinearGradient colors={['#241437', '#512579', '#7541A4']} start={{x:0,y:0}} end={{x:1,y:1}}
        style={{ borderRadius: 25, padding: 18, gap: 18 }}>
        <View style={[s.row, { gap: 8 }]}>
          <Ionicons name="phone-portrait-outline" size={19} color="#EAD9FF" />
          <Text style={{ color: 'white', fontSize: 16, fontWeight: '700' }}>On this device</Text>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {counts.map(([label, count], i) => (
            <View key={label} style={{ flex: 1, gap: 4, alignItems: 'center', borderLeftWidth: i ? 1 : 0, borderColor: '#FFFFFF40' }}>
              <Text style={{ color: 'white', fontFamily:'PlusJakartaSans_800ExtraBold', fontSize: 24 }}>{count}</Text>
              <Text style={{ color: '#F0E2FF', fontSize: 12, textAlign: 'center' }}>{label}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>
      <MenuCard>
        <MenuLink icon="cloud-outline" tone="teal" label="Cloud backup"
          detail={locked ? 'Linked to another account' : backupOn ? (status === 'syncing' ? 'Backing up…' : 'Automatic backup on') : 'Off · Back up or restore your records'}
          onPress={() => router.push('/backup')} />
      </MenuCard>
      <SectionTitle>Manage local data</SectionTitle>
      <Card style={{ gap: 12 }}>
        <View style={s.row}>
          <MenuIcon icon="trash-outline" tone="rose" />
          <View style={{flex:1, gap:4}}>
            <Text style={[s.label,{color:palette.ink}]}>Clear device records</Text>
            <Text style={{fontSize:13, lineHeight:19, color:palette.sub}}>
              {locked ? 'Sign in to the account linked to this backup first.' : !hasRecords ? 'No local records available to clear.' :
                'Remove local matches, teams, players, your profile and tournaments from this device. Back up anything you want to keep.'}
            </Text>
          </View>
        </View>
        {!!recoveryCount && <Body muted>Records held for recovery will stay on this device.</Body>}
        <DangerButton label={status === 'syncing' ? 'Waiting for backup…' : 'Clear data'} disabled={disabled} onPress={() => setReview(data)} />
      </Card>
      <SectionTitle>How storage works</SectionTitle>
      <Sections sections={[
        ['Local records', 'Signing out keeps your local records. Clearing data pauses backup. You can restore previously backed-up records from Cloud backup.'],
        ['Account & shared matches', 'Your Google sign-in, settings and shared matches stay in place. People with an invitation can still view shared scores. To request account deletion, open Settings.'],
        ['Career statistics', 'Clearing local matches and player links removes their contribution to your device stats. Your verified career stays online.'],
      ]} />
      <Modal transparent animationType="fade" visible={!!review} onRequestClose={() => { if (!busy) setReview(null); }}>
        <View style={{flex:1, backgroundColor:'#160E27A6', justifyContent:'center', alignItems:'center', padding:20}}>
          <View accessibilityViewIsModal style={{width:'100%', maxWidth:420, maxHeight:'90%', borderRadius:26,
            backgroundColor:isDark?'#241735':'#FFFBFF',overflow:'hidden'}}>
            <ScrollView contentContainerStyle={{padding:22,gap:14}}>
              <MenuIcon icon="trash-outline" tone="rose" />
              <Heading>Clear data from this device?</Heading>
              <Body>{matchCount} {matchCount===1?'match':'matches'} · {data.teams.length} {data.teams.length===1?'team':'teams'} · {tournamentCount} {tournamentCount===1?'tournament':'tournaments'}</Body>
              <Body muted>This also removes local player records, your local profile, player links and your draft. Anything without a backup will be lost permanently.</Body>
              <Body muted>Automatic backup will pause. Your account, online backups, shared scores and other organizers’ tournaments will stay intact.</Body>
              <Action secondary label="Cancel" disabled={busy} onPress={() => setReview(null)} />
              <DangerButton confirm label={busy?'Clearing…':'Clear local data'} disabled={disabled} onPress={() => void clear()} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
