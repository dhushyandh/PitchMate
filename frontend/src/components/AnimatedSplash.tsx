import {useEffect,useState} from 'react';
import {Animated,Easing,StyleSheet,Text,View} from 'react-native';
import Svg,{Circle,G,Path} from 'react-native-svg';
import {BRAND_MARK as M} from '../lib/brand-mark';

const AnimatedView=Animated.View;

export function AnimatedSplash({onFinish}:{onFinish:()=>void}){
  const [stump1]=useState(()=>new Animated.Value(0));
  const [stump2]=useState(()=>new Animated.Value(0));
  const [stump3]=useState(()=>new Animated.Value(0));
  const [trail]=useState(()=>new Animated.Value(0));
  const [ball]=useState(()=>new Animated.Value(0));
  const [wordmark]=useState(()=>new Animated.Value(0));
  const [glow]=useState(()=>new Animated.Value(0));
  const [exit]=useState(()=>new Animated.Value(1));

  useEffect(()=>{
    const anim=Animated.sequence([
      Animated.parallel([
        Animated.timing(stump1,{
          toValue:1,
          duration:380,
          delay:40,
          easing:Easing.out(Easing.back(1.35)),
          useNativeDriver:true,
        }),
        Animated.timing(stump2,{
          toValue:1,
          duration:400,
          delay:120,
          easing:Easing.out(Easing.back(1.4)),
          useNativeDriver:true,
        }),
        Animated.timing(stump3,{
          toValue:1,
          duration:380,
          delay:200,
          easing:Easing.out(Easing.back(1.35)),
          useNativeDriver:true,
        }),
        Animated.timing(trail,{
          toValue:1,
          duration:520,
          delay:260,
          easing:Easing.out(Easing.cubic),
          useNativeDriver:true,
        }),
        Animated.timing(ball,{
          toValue:1,
          duration:440,
          delay:420,
          easing:Easing.out(Easing.back(1.6)),
          useNativeDriver:true,
        }),
        Animated.timing(glow,{
          toValue:1,
          duration:560,
          delay:380,
          easing:Easing.out(Easing.quad),
          useNativeDriver:true,
        }),
        Animated.timing(wordmark,{
          toValue:1,
          duration:420,
          delay:560,
          easing:Easing.out(Easing.cubic),
          useNativeDriver:true,
        }),
      ]),
      Animated.delay(340),
      Animated.timing(exit,{
        toValue:0,
        duration:360,
        easing:Easing.inOut(Easing.cubic),
        useNativeDriver:true,
      }),
    ]);

    anim.start(({finished})=>{
      if(finished)onFinish();
    });
    return()=>anim.stop();
  },[ball,exit,glow,onFinish,stump1,stump2,stump3,trail,wordmark]);

  const size=150;

  return (
    <AnimatedView
      pointerEvents="none"
      accessibilityLabel="Pitchmate loading"
      style={[
        StyleSheet.absoluteFill,
        s.container,
        {
          opacity:exit,
          transform:[
            {
              scale:exit.interpolate({
                inputRange:[0,1],
                outputRange:[1.05,1],
              }),
            },
          ],
        },
      ]}
    >
      {/* Subtle radial-like ambient lavender halo behind mark */}
      <AnimatedView
        style={[
          s.halo,
          {
            opacity:glow.interpolate({
              inputRange:[0,1],
              outputRange:[0,0.22],
            }),
            transform:[
              {
                scale:glow.interpolate({
                  inputRange:[0,1],
                  outputRange:[0.7,1.15],
                }),
              },
            ],
          },
        ]}
      />

      {/* Layered animated brand mark */}
      <View style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
        {/* Stump 1 (left) */}
        <AnimatedView
          style={[
            StyleSheet.absoluteFill,
            {
              opacity:stump1,
              transform:[
                {
                  translateY:stump1.interpolate({
                    inputRange:[0,1],
                    outputRange:[26,0],
                  }),
                },
                {
                  scaleY:stump1.interpolate({
                    inputRange:[0,1],
                    outputRange:[0.55,1],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Path d={M.stumps[0]} fill={M.white}/>
          </Svg>
        </AnimatedView>

        {/* Stump 2 (middle) */}
        <AnimatedView
          style={[
            StyleSheet.absoluteFill,
            {
              opacity:stump2,
              transform:[
                {
                  translateY:stump2.interpolate({
                    inputRange:[0,1],
                    outputRange:[32,0],
                  }),
                },
                {
                  scaleY:stump2.interpolate({
                    inputRange:[0,1],
                    outputRange:[0.5,1],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Path d={M.stumps[1]} fill={M.white}/>
          </Svg>
        </AnimatedView>

        {/* Stump 3 (right) */}
        <AnimatedView
          style={[
            StyleSheet.absoluteFill,
            {
              opacity:stump3,
              transform:[
                {
                  translateY:stump3.interpolate({
                    inputRange:[0,1],
                    outputRange:[26,0],
                  }),
                },
                {
                  scaleY:stump3.interpolate({
                    inputRange:[0,1],
                    outputRange:[0.55,1],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Path d={M.stumps[2]} fill={M.white}/>
          </Svg>
        </AnimatedView>

        {/* Lavender motion trail sweeping diagonally */}
        <AnimatedView
          style={[
            StyleSheet.absoluteFill,
            {
              opacity:trail,
              transform:[
                {
                  translateX:trail.interpolate({
                    inputRange:[0,1],
                    outputRange:[-26,0],
                  }),
                },
                {
                  translateY:trail.interpolate({
                    inputRange:[0,1],
                    outputRange:[20,0],
                  }),
                },
                {
                  scale:trail.interpolate({
                    inputRange:[0,1],
                    outputRange:[0.72,1],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <Path d={M.trail} fill={M.lavender} stroke={M.background} strokeWidth="2" strokeLinejoin="round"/>
          </Svg>
        </AnimatedView>

        {/* Cricket ball + seams arriving along the arc */}
        <AnimatedView
          style={[
            StyleSheet.absoluteFill,
            {
              opacity:ball.interpolate({
                inputRange:[0,0.3,1],
                outputRange:[0,1,1],
              }),
              transform:[
                {
                  translateX:ball.interpolate({
                    inputRange:[0,1],
                    outputRange:[-28,0],
                  }),
                },
                {
                  translateY:ball.interpolate({
                    inputRange:[0,1],
                    outputRange:[20,0],
                  }),
                },
                {
                  scale:ball.interpolate({
                    inputRange:[0,1],
                    outputRange:[0.45,1],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={size} height={size} viewBox="0 0 100 100">
            <G>
              <Circle {...M.ball} fill={M.white}/>
              <Path d={M.seams} stroke={M.background} strokeWidth="1.75" strokeLinecap="round" fill="none"/>
            </G>
          </Svg>
        </AnimatedView>
      </View>

      {/* Wordmark & tagline */}
      <AnimatedView
        style={[
          s.wordmarkWrap,
          {
            opacity:wordmark,
            transform:[
              {
                translateY:wordmark.interpolate({
                  inputRange:[0,1],
                  outputRange:[12,0],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={s.wordmark}>
          pitchmate<Text style={s.dot}>.</Text>
        </Text>
        <Text style={s.tagline}>Every ball. Every story.</Text>
      </AnimatedView>
    </AnimatedView>
  );
}

const s=StyleSheet.create({
  container:{
    backgroundColor:M.background,
    alignItems:'center',
    justifyContent:'center',
    zIndex:999,
    elevation:999,
  },
  halo:{
    position:'absolute',
    width:220,
    height:220,
    borderRadius:110,
    backgroundColor:M.lavender,
  },
  wordmarkWrap:{
    marginTop:14,
    alignItems:'center',
    gap:4,
  },
  wordmark:{
    color:'#FFFFFF',
    fontSize:34,
    fontFamily:'PlusJakartaSans_800ExtraBold',
    letterSpacing:-1.3,
  },
  dot:{
    color:M.lavender,
  },
  tagline:{
    color:'#D8C6EB',
    fontSize:13,
    fontFamily:'PlusJakartaSans_600SemiBold',
    letterSpacing:0.2,
  },
});
