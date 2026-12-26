import { Pressable, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCloud } from '../lib/cloud';
import { Panel } from './Highlights';
import { PlayerAvatar } from './PlayerAvatar';

export function PlayerIdentity({
  name,
  detail,
  action,
  onPressAvatar,
}: {
  name: string;
  detail: string;
  action?: React.ReactNode;
  onPressAvatar?: () => void;
}) {
  const { session } = useCloud();
  const metadata = session?.user.user_metadata;
  const photo = metadata?.avatar_url ?? metadata?.picture;
  const avatarNode = (
    <View style={{ position: 'relative' }}>
      <PlayerAvatar
        name={name}
        size={54}
        photo={typeof photo === 'string' ? photo : undefined}
        borderColor="#FFFFFFB0"
        borderWidth={2}
        bg="#E6CCFF"
        fg="#402262"
      />
      {onPressAvatar && (
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: '#FFFFFF',
            borderWidth: 1.5,
            borderColor: '#4E2A84',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="camera" size={12} color="#4E2A84" />
        </View>
      )}
    </View>
  );
  return (
    <Panel>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {onPressAvatar ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change player photo"
            onPress={onPressAvatar}
            hitSlop={6}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            {avatarNode}
          </Pressable>
        ) : (
          avatarNode
        )}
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
