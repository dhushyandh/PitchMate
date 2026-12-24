import { useState } from 'react';
import { View, Text, Pressable, Platform } from 'react-native';
import { rescueCopy } from '../lib/rescue-copy';

export function RescueStart({ start }: { start: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function copy() {
    setBusy(true);
    setFailed(false);
    try {
      await rescueCopy();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#201332', justifyContent: 'center', padding: 24, gap: 20 }}>
      <Text style={{ color: '#DCBCFF', fontWeight: '800', letterSpacing: 2 }}>PITCHMATE / RECOVERY</Text>
      <Text accessibilityRole="header" style={{ fontSize: 32, color: 'white', fontWeight: '800' }}>
        Open offline
      </Text>
      <Text style={{ fontSize: 16, color: '#F3E9FF', lineHeight: 25 }}>
        Cloud sync is off. Your matches haven’t been loaded yet. You can save a private copy of your
        scorecards and player details before continuing.
      </Text>
      {Platform.OS === 'android' && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={copy}
          style={{ padding: 16, borderRadius: 24, borderWidth: 1, borderColor: '#CBA4F4' }}
        >
          <Text style={{ textAlign: 'center', color: 'white', fontWeight: '700' }}>
            {busy ? 'Preparing copy…' : 'Save private database copy'}
          </Text>
        </Pressable>
      )}
      {failed && (
        <Text style={{ color: '#FFC9D0' }}>
          Couldn’t export a copy. Keep the app installed and don’t clear storage.
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={start}
        style={{ backgroundColor: '#DCC1FF', padding: 16, borderRadius: 24 }}
      >
        <Text style={{ textAlign: 'center', color: '#251338', fontWeight: '700' }}>Continue offline</Text>
      </Pressable>
    </View>
  );
}
