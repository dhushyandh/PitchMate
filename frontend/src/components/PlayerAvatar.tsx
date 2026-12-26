import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { usePlayerAvatar } from '../lib/player-avatars';
import { useTheme } from '../lib/theme';

export function PlayerAvatar({
  name,
  size = 36,
  photo,
  borderColor,
  borderWidth = 0,
  bg,
  fg,
}: {
  name: string;
  size?: number;
  photo?: string | null;
  borderColor?: string;
  borderWidth?: number;
  bg?: string;
  fg?: string;
}) {
  const { palette } = useTheme();
  const uri = usePlayerAvatar(name, photo);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
  const showImage = !!uri && failedUri !== uri;
  const radius = size / 2;
  const innerSize = Math.max(0, size - borderWidth * 2);
  const backgroundColor = bg ?? palette.accentSoft;
  const textColor = fg ?? palette.accent;
  const fontSize = Math.max(10, Math.round(size * 0.34));

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor,
        borderColor: borderColor ?? 'transparent',
        borderWidth,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {showImage ? (
        <Image
          source={{ uri }}
          accessibilityLabel={`${name || 'Player'} photo`}
          resizeMode="cover"
          onError={() => setFailedUri(uri)}
          style={{ width: innerSize, height: innerSize, borderRadius: innerSize / 2 }}
        />
      ) : initials ? (
        <Text
          style={{
            fontSize,
            fontFamily: 'PlusJakartaSans_800ExtraBold',
            color: textColor,
          }}
        >
          {initials}
        </Text>
      ) : (
        <Ionicons name="person-outline" size={Math.round(size * 0.48)} color={textColor} />
      )}
    </View>
  );
}
