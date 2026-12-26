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
  borderWidth,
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
  const { palette, isDark } = useTheme();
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
  const resolvedBorderWidth = borderWidth ?? (showImage ? 1 : 0);
  const resolvedBorderColor =
    borderColor ?? (showImage ? (isDark ? '#FFFFFF26' : '#00000014') : 'transparent');
  const radius = size / 2;
  const innerSize = Math.max(0, size - resolvedBorderWidth * 2);
  const backgroundColor = bg ?? (isDark ? '#322248' : palette.accentSoft);
  const textColor = fg ?? (isDark ? '#E9D5FF' : palette.accent);
  const fontSize = Math.max(10, Math.round(size * 0.35));

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor,
        borderColor: resolvedBorderColor,
        borderWidth: resolvedBorderWidth,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        flexShrink: 0,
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
          numberOfLines={1}
          style={{
            fontSize,
            lineHeight: Math.round(fontSize * 1.15),
            fontFamily: 'PlusJakartaSans_800ExtraBold',
            color: textColor,
            letterSpacing: -0.2,
          }}
        >
          {initials}
        </Text>
      ) : (
        <Ionicons name="person" size={Math.round(size * 0.48)} color={textColor} />
      )}
    </View>
  );
}
