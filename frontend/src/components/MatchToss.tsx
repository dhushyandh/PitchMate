import { useState, useRef, useEffect } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { nativeDriver, useReducedMotion } from './Feedback';
import { Action, Body, Heading, s } from './ui';

export function MatchToss() {
  const reduced = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(1));
  const [result, setResult] = useState<'Heads' | 'Tails' | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef<Animated.CompositeAnimation | null>(null);
  useEffect(
    () => () => {
      const prev = running.current;
      running.current = null;
      prev?.stop();
    },
    [],
  );
  function flip() {
    if (running.current) return;
    const side = Math.random() < 0.5 ? 'Heads' : 'Tails';
    if (reduced) {
      setResult(side);
      return;
    }
    setBusy(true);
    progress.setValue(0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 950,
      easing: Easing.linear,
      useNativeDriver: nativeDriver,
    });
    running.current = anim;
    anim.start(({ finished }) => {
      if (running.current !== anim) return;
      running.current = null;
      if (finished) setResult(side);
      setBusy(false);
    });
  }
  return (
    <View style={{ gap: 10 }}>
      <View style={s.row}>
        <Animated.View
          accessible={false}
          style={{
            transform: [
              { perspective: 400 },
              {
                translateY: progress.interpolate({
                  inputRange: [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1],
                  outputRange: [0, -14, -21, -22, -21, -14, 0],
                }),
              },
              { rotateX: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '1080deg'] }) },
            ],
          }}
        >
          <LinearGradient
            colors={['#FFECC1', '#F4AB45', '#FFE3A2']}
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              borderWidth: 3,
              borderColor: '#DA9534',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Text style={{ fontFamily: 'PlusJakartaSans_800ExtraBold', fontSize: 25, color: '#713813' }}>
              {busy ? '✦' : (result?.[0] ?? '?')}
            </Text>
          </LinearGradient>
        </Animated.View>
        <View accessibilityLiveRegion="polite" style={{ flex: 1, gap: 4 }}>
          <Heading>{busy ? 'Flipping…' : (result ?? 'Coin toss')}</Heading>
          <Body muted>
            {result && !busy ? 'Let the winner choose who bats first.' : 'Call heads or tails before flipping.'}
          </Body>
        </View>
      </View>
      <Action
        secondary
        label={busy ? 'Flipping…' : result ? 'Flip again' : 'Flip coin'}
        disabled={busy}
        onPress={flip}
      />
    </View>
  );
}
