import {Skeleton,usePull} from './Refresh';
import React, {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {Keyboard,View,Text,StyleSheet,Pressable,TextInput,ScrollView,KeyboardAvoidingView,Platform,type TextInputProps,type ViewStyle} from 'react-native';
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {LinearGradient} from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import {router,useFocusEffect} from 'expo-router';
import {derive,oversText,recordedTotal,type Side,type Match,type ScoreState,type Team} from '../../../shared/scoring-engine/index';
import {useTheme} from '../lib/theme';

export const colors={ink:'#241C32',sub:'#74667F',accent:'#7642B9',line:'#FFFFFF',card:'rgba(255,255,255,0.66)',green:'#16834A',pink:'#C84267'};

export function Screen({children,scroll=true,footer,compact=false}:{children:ReactNode;scroll?:boolean;footer?:ReactNode;compact?:boolean}){
  const pull=usePull(scroll);
  const {bottom}=useSafeAreaInsets();
  const {palette}=useTheme();
  const scrollRef=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [keyboardHeight,setKeyboardHeight]=useState(0);
  useEffect(()=>{
    const show=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillShow':'keyboardDidShow',e=>setKeyboardHeight(e.endCoordinates.height));
    const hide=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillHide':'keyboardDidHide',()=>setKeyboardHeight(0));
    return()=>{show.remove();hide.remove()};
  },[]);
  useFocusEffect(useCallback(()=>{
    if(scroll)scrollRef.current?.scrollTo({y:0,animated:false});
  },[scroll]));
  const kbPadding=keyboardHeight>0?keyboardHeight+96:0;
  return <View style={{flex:1,backgroundColor:palette.bg}}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={palette.gradient} locations={[0,.35,.72,1]} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill}/>
    </View>
    <SafeAreaView style={{flex:1}} edges={footer?['top','left','right','bottom']:['top','left','right']}>
      <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'} keyboardVerticalOffset={Platform.OS==='ios'?0:12}>
        {scroll?<ScrollView ref={scrollRef} {...pull} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={{padding:compact?14:20,paddingBottom:footer?Math.max(24,kbPadding?96:24):compact?Math.max(40+bottom,kbPadding):Math.max(112+bottom,kbPadding),gap:compact?12:18}}>{children}</ScrollView>:<View style={{flex:1,padding:20,gap:12}}>{children}</View>}
        {footer&&<View style={{paddingHorizontal:12,paddingBottom:keyboardHeight>0?10:8,paddingTop:5}}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  </View>;
}

export function Title({children}:{children:ReactNode}){const {palette}=useTheme();return <Text style={[s.title,{color:palette.ink}]}>{children}</Text>}
export function Heading({children}:{children:ReactNode}){const {palette}=useTheme();return <Text style={[s.heading,{color:palette.ink}]}>{children}</Text>}
export function Body({children,muted=false}:{children:ReactNode;muted?:boolean}){const {palette}=useTheme();return <Text style={[s.body,{color:muted?palette.sub:palette.ink}]}>{children}</Text>}
export function Card({children,style}:{children:ReactNode;style?:ViewStyle}){const {palette}=useTheme();return <View style={[s.card,{backgroundColor:palette.card,borderColor:palette.cardBorder},style]}>{children}</View>}

export function Action({label,onPress,icon,secondary=false,disabled=false}:{label:string;onPress:()=>void;icon?:React.ComponentProps<typeof Ionicons>['name'];secondary?:boolean;disabled?:boolean}){
  const {palette}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({pressed})=>[{opacity:disabled ? 0.45 : pressed ? 0.75 : 1},s.actionBase,secondary&&{backgroundColor:palette.secondaryBg,borderColor:palette.secondaryBorder,borderWidth:1}]}>{secondary?<View style={s.actionInner}>{icon&&<Ionicons name={icon} size={20} color={palette.ink}/>}<Text style={[s.secondaryText,{color:palette.ink}]}>{label}</Text></View>:<LinearGradient colors={palette.actionGradient} start={{x:0,y:0}} end={{x:1,y:1}} style={s.actionInner}>{icon&&<Ionicons name={icon} size={20} color="#FFF"/>}<Text style={s.actionText}>{label}</Text></LinearGradient>}</Pressable>;
}

export function Field({label,onClear,...props}:TextInputProps&{label:string;onClear?:()=>void}){
  const {palette}=useTheme();
  const showClear=!!onClear&&typeof props.value==='string'&&props.value.length>0;
  return (
    <View style={{gap:7}}>
      <Text style={[s.label,{color:palette.ink}]}>{label}</Text>
      <View style={{position:'relative',justifyContent:'center'}}>
        <TextInput
          placeholderTextColor={palette.placeholder}
          autoCorrect={false}
          {...props}
          style={[s.field,{backgroundColor:palette.fieldBg,borderColor:palette.fieldBorder,color:palette.ink,...(onClear?{paddingRight:44}:{})},props.style]}
        />
        {showClear&&(
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            hitSlop={8}
            onPress={onClear}
            style={{position:'absolute',right:8,width:32,height:32,borderRadius:16,alignItems:'center',justifyContent:'center'}}
          >
            <Ionicons name="close-circle" size={20} color={palette.sub}/>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export function Chip({label,selected,onPress}:{label:string;selected:boolean;onPress:()=>void}){
  const {palette,isDark}=useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{selected}}
      onPress={onPress}
      style={({pressed})=>[
        s.chip,
        {
          backgroundColor:selected?palette.accent:(isDark?'rgba(255,255,255,0.06)':palette.card),
          borderColor:selected?palette.accent:palette.cardBorder,
          borderWidth:1,
          opacity:pressed?0.78:1,
        },
      ]}
    >
      <Text numberOfLines={1} style={{fontSize:12.5,fontWeight:'700',letterSpacing:0.1,color:selected?'#FFFFFF':palette.ink}}>{label}</Text>
    </Pressable>
  );
}

export function Back({title,right}:{title:string;right?:ReactNode}){
  const {palette}=useTheme();
  return <View style={s.between}><Pressable accessibilityLabel="Back" onPress={()=>router.back()} style={[s.circle,{backgroundColor:palette.circleBg}]}><Ionicons name="arrow-back" size={22} color={palette.ink}/></Pressable><Text numberOfLines={2} style={{fontSize:17,fontWeight:'700',color:palette.ink,flex:1,textAlign:'center'}}>{title}</Text>{right||<View style={{width:44}}/>}</View>;
}

export function IconButton({icon,label,onPress}:{icon:React.ComponentProps<typeof Ionicons>['name'];label:string;onPress:()=>void}){
  const {palette}=useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.circle,{backgroundColor:palette.circleBg}]}><Ionicons name={icon} size={21} color={palette.ink}/></Pressable>;
}

export function Badge({team,size=54}:{team:Team;size?:number}){
  const {palette}=useTheme();
  const str=team.name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  const v=[...team.name].reduce((a,c)=>a+c.charCodeAt(0),0)%4;
  const shades=[['#5557A7','#302D73'],['#287A9B','#11445F'],['#9A5997','#63376C'],['#BC724B','#753B3B']] as const;
  return <View style={{width:size,height:size,borderRadius:size/2,borderWidth:1,borderColor:palette.cardBorder,padding:4,backgroundColor:palette.badgeBg,shadowColor:shades[v][1],shadowOpacity:.16,shadowRadius:9,shadowOffset:{width:0,height:4},elevation:2}}><LinearGradient colors={shades[v]} style={{flex:1,borderRadius:size/2,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#FFFFFF77'}}><Text style={{color:'white',fontWeight:'800',fontSize:size*.28,letterSpacing:.4}}>{str||'XI'}</Text></LinearGradient></View>;
}

export const MatchCard=React.memo(function MatchCard({match,precomputedState}:{match:Match;precomputedState?:ScoreState}){
  const {palette}=useTheme();
  const state=precomputedState??derive(match),i=state.innings.at(-1),active=state.phase==='scoring';
  const status=state.phase==='completed'?'Completed':state.phase==='setup'?'Ready to start':state.phase==='innings-break'?'Innings break':'Live';
  return <Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/match/[id]',params:{id:match.config.id}})}>
  <View style={{borderWidth:1,borderColor:palette.cardBorder,borderRadius:30,overflow:'hidden',backgroundColor:palette.card}}>
  <LinearGradient colors={palette.cardGradient} start={{x:0,y:0}} end={{x:1,y:1}} style={{padding:16,gap:16}}>
    <View style={s.between}><View style={{flexDirection:'row',gap:5,alignItems:'center',paddingVertical:5,paddingHorizontal:9,backgroundColor:palette.circleBg,borderRadius:20}}><View style={{height:7,width:7,borderRadius:4,backgroundColor:active?palette.green:palette.accent}}/><Text style={{...s.status,color:active?palette.green:palette.sub}}>{status}</Text></View><Text style={{color:palette.sub,fontSize:12,fontWeight:'600'}}>{match.config.overs} overs · {match.config.initialTarget!==undefined?'Chase '+match.config.initialTarget:match.config.ground||'Local match'}</Text></View>
    <View style={s.row}>{match.config.teams.map((team,side)=>{const inn=state.innings.find(x=>x.batting===side);const isBatting=active&&i?.batting===side;return <React.Fragment key={team.id}>{side===1&&<View style={{gap:3,alignItems:'center'}}><Text style={{fontSize:12,letterSpacing:1.4,color:palette.sub,fontWeight:'700'}}>VS</Text><View style={{height:34,width:1,backgroundColor:palette.divider}}/></View>}<View style={{alignItems:'center',gap:6,flex:1}}><Badge team={team} size={62}/><Text style={[s.team,{fontSize:14,color:palette.ink}]} numberOfLines={1}>{team.name}</Text><Text style={[s.score,{fontSize:36,color:isBatting?palette.ink:palette.sub}]}>{inn?`${inn.runs}/${inn.wickets}`:recordedTotal(state,match.config,side as Side)??'—'}</Text><Text style={{fontSize:12,color:palette.sub}}>{inn?`${oversText(inn.balls)} overs`:match.config.initialTarget!==undefined?'Target '+(match.config.initialTarget-1):'Yet to bat'}</Text></View></React.Fragment>})}</View>
    <View style={{height:1,backgroundColor:palette.divider}}/>
    <View style={s.between}><View style={{flex:1}}><Text style={{color:palette.ink,fontWeight:'700',fontSize:14}}>{state.result|| (i?'Open scorecard':'Start match')}</Text>{active&&i&&<Text style={{color:palette.sub,fontSize:12,marginTop:3}}>{match.config.initialTarget!==undefined?'Chase mode':'Innings '+state.innings.length} · {match.config.teams[i.batting].name} batting</Text>}</View><View style={{width:35,height:35,borderRadius:18,backgroundColor:palette.circleBg,alignItems:'center',justifyContent:'center'}}><Ionicons name="arrow-forward" size={18} color={palette.ink}/></View></View>
  </LinearGradient></View></Pressable>;
});

export function Empty({title,detail}:{title:string;detail:string}){const {palette}=useTheme();return <Card style={{alignItems:'center',paddingVertical:28}}><Ionicons name="clipboard-outline" size={36} color={palette.accent}/><Heading>{title}</Heading><Body muted>{detail}</Body></Card>}

export function ErrorBanner({
  title='Something went wrong',
  message,
  onRetry,
  retryLabel='Retry'
}:{
  title?:string;
  message:string;
  onRetry?:()=>void;
  retryLabel?:string;
}){
  const {isDark}=useTheme();
  const raw=message
    .replace(/^ApiHttpError:\s*/i,'')
    .replace(/^Error:\s*/i,'')
    .trim();
  const looksTechnical=!raw||/\[object Object\]|route\s+(get|post|put|delete|patch)\s+\/|south\s*click|aborted|fetch failed|network request failed/i.test(raw);
  const clean=looksTechnical?'Please check your connection and try again.':raw;
  const border=isDark?'#B9385C':'#DC4C64';
  const bg=isDark?'#321623':'#FFF2F4';
  const iconBg=isDark?'#4E1E32':'#FDE0E5';
  const fg=isDark?'#FF9FB3':'#B4233E';
  const sub=isDark?'#E6B8C3':'#7A2E3D';
  const btnBg=isDark?'#D93E5C':'#B4233E';
  return (
    <View
      accessibilityRole="alert"
      style={{
        backgroundColor:bg,
        borderColor:border,
        borderWidth:1.5,
        borderRadius:22,
        padding:14,
        gap:12
      }}
    >
      <View style={{flexDirection:'row',alignItems:'center',gap:11}}>
        <View style={{width:40,height:40,borderRadius:13,backgroundColor:iconBg,alignItems:'center',justifyContent:'center'}}>
          <Ionicons name="alert-circle-outline" size={22} color={fg}/>
        </View>
        <View style={{flex:1,gap:2}}>
          <Text style={{fontSize:14.5,fontWeight:'800',color:fg}}>{title}</Text>
          <Text style={{fontSize:12.5,lineHeight:18,color:sub,fontWeight:'600'}}>{clean}</Text>
        </View>
      </View>
      {onRetry&&(
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={({pressed})=>({
            flexDirection:'row',
            alignItems:'center',
            justifyContent:'center',
            gap:6,
            paddingVertical:11,
            borderRadius:15,
            backgroundColor:btnBg,
            opacity:pressed?0.8:1
          })}
        >
          <Ionicons name="refresh-outline" size={17} color="#FFFFFF"/>
          <Text style={{fontSize:13.5,fontWeight:'800',color:'#FFFFFF'}}>{retryLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Loading(){return <Screen scroll={false}><Skeleton/></Screen>}

export const s=StyleSheet.create({
  title:{fontSize:28,fontFamily:'PlusJakartaSans_800ExtraBold',letterSpacing:-1,color:colors.ink},
  heading:{fontSize:18,fontFamily:'PlusJakartaSans_600SemiBold',letterSpacing:-.4,color:colors.ink},
  body:{fontSize:15,color:colors.ink,lineHeight:21},
  label:{fontSize:14,fontWeight:'700',color:colors.ink},
  card:{backgroundColor:colors.card,borderColor:colors.line,borderWidth:1,borderRadius:26,padding:16,gap:14},
  row:{flexDirection:'row',alignItems:'center',gap:12},
  between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
  actionBase:{borderRadius:24,overflow:'hidden'},
  actionInner:{minHeight:52,paddingHorizontal:12,paddingVertical:13,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9},
  actionText:{color:'white',fontWeight:'700',fontSize:15},
  secondary:{backgroundColor:'rgba(255,255,255,0.7)',borderColor:'#fff',borderWidth:1},
  secondaryText:{fontSize:15,fontWeight:'700',color:colors.ink},
  field:{backgroundColor:'rgba(255,255,255,.72)',borderColor:'#fff',borderWidth:1,borderRadius:17,fontSize:16,color:colors.ink,padding:14,minHeight:50},
  chip:{paddingHorizontal:13,paddingVertical:7,minHeight:34,borderRadius:17,alignItems:'center',justifyContent:'center'},
  circle:{width:44,height:44,borderRadius:22,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'},
  status:{fontWeight:'700',fontSize:12},
  score:{fontSize:31,fontWeight:'800',color:colors.ink,letterSpacing:-1},
  team:{fontSize:13,fontWeight:'700',color:colors.ink,textAlign:'center'}
});
