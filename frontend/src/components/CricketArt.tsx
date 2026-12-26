import { Image, Pressable, Text, View } from 'react-native';
import { useTheme } from '../lib/theme';
import { Body, Card } from './ui';

// A single bundled 3×2 atlas keeps all six illustrations available offline.
const cells = { ground: 0, helmet: 1, shirts: 2, bag: 3, chart: 4, award: 5 };
type Art = keyof typeof cells;
export function CricketArt({ kind, size = 84 }: { kind: Art; size?: number }) {
  const cell = cells[kind];
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={{
        width: size,
        height: size,
        overflow: 'hidden',
        borderRadius: size * 0.28,
        backgroundColor: '#f0e0ff',
      }}
    >
      <Image
        accessible={false}
        fadeDuration={0}
        source={require('../../assets/cricket/kit.jpg')}
        style={{
          width: size * 3,
          height: size * 2,
          position: 'absolute',
          top: -Math.floor(cell / 3) * size,
          left: -(cell % 3) * size,
        }}
      />
    </View>
  );
}
export function IllustratedEmpty({ kind, title, detail, action }: { kind: Art; title: string; detail: string; action?: {label:string; onPress:()=>void} }) {
  const { palette } = useTheme();
  const content = (
    <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 13, padding: 14 }}>
      <CricketArt kind={kind} />
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={{ fontFamily: 'PlusJakartaSans_800ExtraBold', fontSize: 16, color: palette.ink }}>
          {title}
        </Text>
        <Body muted>{detail}</Body>
        {action && (
          <View style={{ alignSelf: 'flex-start', backgroundColor: palette.accentSoft, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, marginTop: 4 }}>
            <Text style={{ fontWeight: '700', fontSize: 13, color: palette.accent }}>{action.label}  →</Text>
          </View>
        )}
      </View>
    </Card>
  );
  return action ? (
    <Pressable accessibilityRole="button" accessibilityLabel={title + '. ' + detail + ' ' + action.label}
      onPress={action.onPress} style={({pressed}) => ({ opacity: pressed ? 0.76 : 1 })}>
      {content}
    </Pressable>
  ) : content;
}
