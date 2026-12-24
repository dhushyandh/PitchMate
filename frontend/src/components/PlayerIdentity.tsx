import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCloud } from '../lib/cloud';
import { Panel } from './Highlights';

export function PlayerIdentity({
  name,
  detail,
  action,
}: {
  name: string;
  detail: string;
  action?: React.ReactNode;
}) {
  const { session } = useCloud();
  const metadata = session?.user.user_metadata;
  const photo = metadata?.avatar_url ?? metadata?.picture;
  const [failed, setFailed] = useState('');
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase();
  return (
    <Panel>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <View
          style={{
            width: 54,
            height: 54,
            borderRadius: 27,
            backgroundColor: '#E6CCFF',
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 2,
            borderColor: '#FFFFFFB0',
          }}
        >
          {typeof photo === 'string' && photo.startsWith('https://') && failed !== photo ? (
            <Image
              source={{ uri: photo }}
              onError={() => setFailed(photo)}
              style={{ width: 50, height: 50, borderRadius: 25 }}
            />
          ) : initials ? (
            <Text style={{ fontSize: 18, fontFamily: 'PlusJakartaSans_800ExtraBold', color: '#402262' }}>
              {initials}
            </Text>
          ) : (
            <Ionicons name="person-outline" size={24} color="#402262" />
          )}
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <Text
            style={{
              fontSize: 19,
              fontFamily: 'PlusJakartaSans_800ExtraBold',
              color: 'white',
              letterSpacing: -0.5,
            }}
          >
            {name || 'Your profile'}
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 18, color: '#ECDDFF' }}>{detail}</Text>
        </View>
        {action}
      </View>
    </Panel>
  );
}
