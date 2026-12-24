import { useEffect, useState } from 'react';
import { Animated, Easing, Platform, View } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { Highlight } from '../lib/cricket-events';

export function CricketMotion({ event, reduced }: { event: Highlight; reduced: boolean }) {
  const [v] = useState(() => new Animated.Value(reduced ? 1 : 0));
  useEffect(() => {
    if (reduced) {
      v.setValue(1);
      return;
    }
    const anim = Animated.timing(v, {
      toValue: 1,
      duration: 780,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
    });
    anim.start();
    return () => anim.stop();
  }, [v, reduced]);
  const curve = (outputRange: number[]) =>
    v.interpolate({ inputRange: outputRange.map((_, i) => i / (outputRange.length - 1)), outputRange });
  const rotate = (degrees: number) =>
    v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', degrees + 'deg'] });
  const wicket = event === 'wicket',
    boundary = event === 'six' || event === 'four';
  return (
    <View
      pointerEvents="none"
      style={{
        height: 52,
        width: 58,
        backgroundColor: '#40205F',
        borderRadius: 15,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {wicket ? (
        <>
          {[-1, 0, 1].map((n) => (
            <Animated.View
              key={n}
              style={{
                position: 'absolute',
                bottom: 8,
                left: 27 + n * 9,
                height: 27,
                width: 4,
                borderRadius: 2,
                backgroundColor: '#FFE6B7',
                transform: [{ rotate: n === 0 ? rotate(24) : '0deg' }],
              }}
            />
          ))}
          {[-1, 1].map((n) => (
            <Animated.View
              key={n}
              style={{
                position: 'absolute',
                left: 24 + 5 * n,
                top: 13,
                width: 10,
                height: 3,
                borderRadius: 1,
                backgroundColor: '#F9C685',
                transform: [
                  { translateX: curve([0, 0, 6 * n, 14 * n]) },
                  { translateY: curve([0, 0, -9, 1, 22]) },
                  { rotate: rotate(n * 220) },
                ],
              }}
            />
          ))}
        </>
      ) : boundary ? (
        <Animated.Text
          style={{
            color: event === 'four' ? '#E5C7FF' : '#A7F0D2',
            fontFamily: 'PlusJakartaSans_800ExtraBold',
            fontSize: 32,
            transform: [{ scale: curve([0.3, 1.12, 1, 1, 1]) }],
          }}
        >
          {event === 'four' ? '4' : '6'}
        </Animated.Text>
      ) : (
        <Animated.View
          style={{
            transform: [
              { translateY: curve([13, -3, 0, 0]) },
              { rotate: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: ['-50deg', '6deg', '0deg'] }) },
            ],
          }}
        >
          <MaterialCommunityIcons
            name={
              event === 'over'
                ? 'check-circle-outline'
                : event === 'century' || event.endsWith('-wickets')
                  ? 'trophy'
                  : 'cricket'
            }
            size={32}
            color="#FFD58E"
          />
        </Animated.View>
      )}
      {(boundary || wicket) && (
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 11,
            height: 11,
            borderRadius: 6,
            backgroundColor: '#FA5577',
            overflow: 'hidden',
            transform: [
              { translateX: curve(wicket ? [-10, 21, 34, 44, 43] : [-8, 8, 23, 39, 45]) },
              {
                translateY: curve(
                  event === 'six' ? [39, 20, 8, 4, 6] : wicket ? [36, 27, 18, 25, 37] : [38, 31, 38, 32, 37],
                ),
              },
              { rotate: rotate(420) },
            ],
          }}
        >
          <View style={{ height: 1.5, backgroundColor: 'white', marginTop: 5 }} />
        </Animated.View>
      )}
    </View>
  );
}
