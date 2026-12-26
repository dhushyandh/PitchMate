import { useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCloud } from '../lib/cloud';
import { useData } from '../lib/data';
import { normalizePlayerKey, usePlayerAvatar } from '../lib/player-avatars';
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
  const { session } = useCloud();
  const { data } = useData();

  const { aliases, resolvedFallback } = useMemo(() => {
    const meta = session?.user.user_metadata;
    const rawAliases = [
      data.localProfile?.displayName,
      data.name,
      typeof meta?.full_name === 'string' ? meta.full_name : undefined,
      typeof meta?.name === 'string' ? meta.name : undefined,
      ...data.playerLinks.flatMap((link) => link.names),
    ].filter((x): x is string => typeof x === 'string' && x.trim().length > 0);

    const normalizedTarget = normalizePlayerKey(name);
    const keySet = new Set(rawAliases.map(normalizePlayerKey));
    const isMe = !!normalizedTarget && keySet.has(normalizedTarget);

    const googlePhoto =
      typeof meta?.avatar_url === 'string'
        ? meta.avatar_url
        : typeof meta?.picture === 'string'
          ? meta.picture
          : undefined;

    return {
      aliases: isMe ? rawAliases : undefined,
      resolvedFallback: photo ?? (isMe ? googlePhoto : undefined),
    };
  }, [data.localProfile?.displayName, data.name, data.playerLinks, name, photo, session?.user.user_metadata]);

  const uri = usePlayerAvatar(name, resolvedFallback, aliases);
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
