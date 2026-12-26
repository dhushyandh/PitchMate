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
  photoActions,
}: {
  name: string;
  detail: string;
  action?: React.ReactNode;
  onPressAvatar?: () => void;
  photoActions?: React.ReactNode;
}) {
  const { session } = useCloud();
  const metadata = session?.user.user_metadata;
  const photo = metadata?.avatar_url ?? metadata?.picture;
  const avatarNode = (
    <View style={{ position: 'relative' }}>
      <PlayerAvatar
        name={name}
        size={60}
        photo={typeof photo === 'string' ? photo : undefined}
        borderColor="#FFFFFFCC"
        borderWidth={2}
        bg="#E9D5FF"
        fg="#3B1E66"
      />
      {onPressAvatar && (
        <View
          style={{
            position: 'absolute',
            right: -1,
            bottom: -1,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: '#FFFFFF',
            borderWidth: 2,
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
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 13, alignItems: 'center' }}>
          {onPressAvatar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change player photo"
              onPress={onPressAvatar}
              hitSlop={6}
              style={({ pressed }) => ({ opacity: pressed ? 0.82 : 1 })}
            >
              {avatarNode}
            </Pressable>
          ) : (
            avatarNode
          )}
          <View style={{ flex: 1, gap: 4 }}>
            <Text
              numberOfLines={1}
              style={{
                fontSize: 19,
                fontFamily: 'PlusJakartaSans_800ExtraBold',
                color: '#FFFFFF',
                letterSpacing: -0.4,
              }}
            >
              {name || 'Your profile'}
            </Text>
            {!!detail && (
              <Text numberOfLines={2} style={{ fontSize: 12.5, lineHeight: 17, color: '#EFE3FF', fontWeight: '600' }}>
                {detail}
              </Text>
            )}
          </View>
          {action}
        </View>
        {photoActions}
      </View>
    </Panel>
  );
}
