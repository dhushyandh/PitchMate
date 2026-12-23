import {useEffect, useState} from 'react';
import {AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View} from 'react-native';
import Svg, {Circle, Path} from 'react-native-svg';
import {BRAND_MARK as mark} from '../lib/brand-mark';

const duration = 2180;
const size = 160;
const lift = 44;
const seam = 'M5 80 C51 34 109 126 155 80';
const ease = Easing.out(Easing.cubic);

// One native clock keeps the artwork in sync while the app loads underneath.
function segment(clock: Animated.Value, start: number, end: number, from = 0, to = 1) {
  return clock.interpolate({
    inputRange: [start, end], outputRange: [from, to], extrapolate: 'clamp',
    easing: ease,
  });
}

function Orbit({clock}: {clock: Animated.Value}) {
  const angle = (start: number, end: number, degrees: number) =>
    clock.interpolate({
      inputRange: [start, end], outputRange: ['0deg', degrees + 'deg'], extrapolate: 'clamp',
    });
  return (
    <Animated.View style={[styles.layer, {
      opacity: segment(clock, 820, 1220, 1, 0),
      transform: [{rotate: '-24deg'}, {scale: segment(clock, 0, 340)}],
    }]}>
      <View style={[styles.layer, {top: 48, height: 64, overflow: 'hidden'}]}>
        <Svg width={size} height={64} viewBox="0 48 160 64">
          {[-6, 6].map(y => <Path key={y} transform={`translate(0 ${y})`} d={seam} stroke={mark.lavender}
            strokeDasharray="4 4" strokeWidth={1.7} fill="none"/>)}
          <Path d={seam} stroke={mark.lavender} strokeWidth={2.7} fill="none"/>
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, {backgroundColor: mark.background,
          transform: [{translateX: segment(clock, 150, 940, 0, size)}]}]}/>
      </View>
      {/* Clip the two rotating semicircles to trace the orbit clockwise. */}
      {[0, 1].map(half => (
        <View key={half} style={{height: 80, overflow: 'hidden'}}>
          <Animated.View style={{top: -80 * half, height: size, transform: [
            {rotate: angle(150 + half * 395, 545 + half * 395, 180)},
          ]}}>
            <Svg width={size} height={size}>
              <Path d={half ? 'M4 80 A76 76 0 0 1 156 80' : 'M4 80 A76 76 0 0 0 156 80'}
                stroke={mark.lavender} strokeWidth={2} fill="none"/>
            </Svg>
          </Animated.View>
        </View>
      ))}
      <Animated.View style={[styles.layer, {transform: [{rotate: angle(150, 940, 360)}]}]}>
        <View style={styles.dot}/>
      </Animated.View>
    </Animated.View>
  );
}

function Logo({clock}: {clock: Animated.Value}) {
  const reveal = segment(clock, 800, 1260);
  return (
    <Animated.View style={[styles.layer, {opacity: reveal}]}>
      <Animated.View style={[styles.layer, {transform: [{scale: segment(clock, 800, 1260, .72, 1)}]}]}>
        {mark.stumps.map((d, i) => (
          <Animated.View key={d} style={[styles.layer, {transformOrigin: '50% 81%',
            transform: [{scaleY: segment(clock, 770 + i * 60, 1150 + i * 60)}]}]}>
            <Svg width={size} height={size} viewBox="0 0 100 100">
              <Path d={d} fill={mark.white}/>
            </Svg>
          </Animated.View>
        ))}
        <Animated.View style={[styles.layer, {transformOrigin: '10% 83%',
          transform: [{scale: segment(clock, 930, 1250)}]}]}>
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Path d={mark.trail} fill={mark.lavender} stroke={mark.background} strokeWidth={2} strokeLinejoin="round"/>
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[styles.layer, {transform: [
        {scale: reveal}, {rotate: clock.interpolate({inputRange: [800, 1260],
          outputRange: ['-180deg', '0deg'], extrapolate: 'clamp'})},
      ]}]}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          <Circle {...mark.ball} fill={mark.white}/>
          <Path d={mark.seams} stroke={mark.background} strokeWidth={1.75} strokeLinecap="round" fill="none"/>
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

export function SeamReveal() {
  const [visible, setVisible] = useState(Platform.OS !== 'web');
  const [laidOut, setLaidOut] = useState(false);
  const [clock] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible || !laidOut) return;
    let active = true;
    const dismiss = () => { if (active) setVisible(false); };
    const fallback = setTimeout(dismiss, duration + 500);
    const animation = Animated.timing(clock, {
      toValue: duration, duration, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', enabled => {
      if (enabled) dismiss();
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (!active) return;
      if (enabled) dismiss();
      else animation.start(({finished}) => { if (finished) dismiss(); });
    }).catch(dismiss);
    return () => {
      active = false;
      clearTimeout(fallback);
      listener.remove();
      animation.stop();
    };
  }, [clock, visible, laidOut]);

  if (!visible) return null;
  const entrance = (start: number, offset: number) => ({
    opacity: segment(clock, start, start + 450),
    transform: [{translateY: segment(clock, start, start + 450, offset, 0)}],
  });
  return (
    <Animated.View onLayout={() => setLaidOut(true)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.overlay, {opacity: segment(clock, 1930, duration, 1, 0)}]}>
      <Animated.View style={{width: size, height: size, transform: [{translateY: segment(clock, 175, 900, 0, -lift)}]}}>
        <Orbit clock={clock}/>
        <Animated.View style={[styles.dot, {left: 74, top: 74, width: 12, height: 12,
          opacity: segment(clock, 820, 1220, 1, 0)}]}/>
        <Logo clock={clock}/>
      </Animated.View>
      <View style={styles.caption}>
        <Animated.Text allowFontScaling={false} style={[styles.name, entrance(1020, 17)]}>PitchMate</Animated.Text>
        <Animated.Text allowFontScaling={false} style={[styles.tag, entrance(1260, 8)]}>Every Ball. Every Story.</Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {...StyleSheet.absoluteFill, backgroundColor: mark.background,
    alignItems: 'center', justifyContent: 'center', zIndex: 100},
  layer: {position: 'absolute', width: size, height: size, top: 0, left: 0},
  dot: {position: 'absolute', left: 0, top: 76, width: 8, height: 8, borderRadius: 6, backgroundColor: mark.lavender},
  caption: {position: 'absolute', top: '50%', marginTop: size / 2 - lift, alignItems: 'center'},
  name: {fontFamily: 'PlusJakartaSans_800ExtraBold', fontSize: 42, letterSpacing: -1.6, color: mark.white},
  tag: {fontFamily: 'PlusJakartaSans_400Regular', fontSize: 15, letterSpacing: .35, marginTop: 9, color: mark.lavender},
});
