import {Skeleton,usePull} from './Refresh';
import React, {type ReactNode} from 'react';
import {View,Text,StyleSheet,Pressable,TextInput,ScrollView,KeyboardAvoidingView,Platform,type TextInputProps,type ViewStyle} from 'react-native';
import {SafeAreaView,useSafeAreaInsets} from 'react-native-safe-area-context';
import {LinearGradient} from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import {router} from 'expo-router';
import {derive,oversText,recordedTotal,type Side,type Match,type ScoreState,type Team} from '../../../shared/scoring-engine/index';
export const colors={ink:'#241C32',sub:'#74667F',accent:'#7642B9',line:'#FFFFFF',card:'rgba(255,255,255,0.66)',green:'#16834A',pink:'#C84267'};
export function Screen({children,scroll=true,footer,compact=false}:{children:ReactNode;scroll?:boolean;footer?:ReactNode;compact?:boolean}){
  const pull=usePull(scroll);
  const {bottom}=useSafeAreaInsets();
  return <View style={{flex:1,backgroundColor:'#F2E7FC'}}>
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={['#FCF6FA','#E8DAFE','#F6DCEF','#F2E9FB']} locations={[0,.35,.72,1]} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill}/>
    </View>
    <SafeAreaView style={{flex:1}} edges={footer?['top','left','right','bottom']:['top','left','right']}>
      <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'}>
        {scroll?<ScrollView {...pull} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={{padding:compact?14:20,paddingBottom:footer?24:compact?40+bottom:112+bottom,gap:compact?12:18}}>{children}</ScrollView>:<View style={{flex:1,padding:20,gap:12}}>{children}</View>}
        {footer&&<View style={{paddingHorizontal:12,paddingBottom:8,paddingTop:5}}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  </View>;
}
export function Title({children}:{children:ReactNode}){return <Text style={s.title}>{children}</Text>}
export function Heading({children}:{children:ReactNode}){return <Text style={s.heading}>{children}</Text>}
export function Body({children,muted=false}:{children:ReactNode;muted?:boolean}){return <Text style={[s.body,muted&&{color:colors.sub}]}>{children}</Text>}
export function Card({children,style}:{children:ReactNode;style?:ViewStyle}){return <View style={[s.card,style]}>{children}</View>}
export function Action({label,onPress,icon,secondary=false,disabled=false}:{label:string;onPress:()=>void;icon?:React.ComponentProps<typeof Ionicons>['name'];secondary?:boolean;disabled?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({pressed})=>[{opacity:disabled ? 0.45 : pressed ? 0.75 : 1},s.actionBase,secondary&&s.secondary]}>{secondary?<View style={s.actionInner}>{icon&&<Ionicons name={icon} size={20} color={colors.ink}/>}<Text style={s.secondaryText}>{label}</Text></View>:<LinearGradient colors={['#734AC6','#A965DB','#BF78D0']} start={{x:0,y:0}} end={{x:1,y:1}} style={s.actionInner}>{icon&&<Ionicons name={icon} size={20} color="#FFF"/>}<Text style={s.actionText}>{label}</Text></LinearGradient>}</Pressable>;
}
export function Field({label,...props}:TextInputProps&{label:string}){return <View style={{gap:7}}><Text style={s.label}>{label}</Text><TextInput placeholderTextColor="#75667E" autoCorrect={false} {...props} style={[s.field,props.style]}/></View>}
export function Chip({label,selected,onPress}:{label:string;selected:boolean;onPress:()=>void}){return <Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={[s.chip,selected&&{backgroundColor:colors.accent}]}><Text style={{fontSize:14,fontWeight:'700',color:selected?'white':colors.ink}}>{label}</Text></Pressable>}
export function Back({title,right}:{title:string;right?:ReactNode}){return <View style={s.between}><Pressable accessibilityLabel="Back" onPress={()=>router.back()} style={s.circle}><Ionicons name="arrow-back" size={22} color={colors.ink}/></Pressable><Text numberOfLines={2} style={{fontSize:17,fontWeight:'700',color:colors.ink,flex:1,textAlign:'center'}}>{title}</Text>{right||<View style={{width:44}}/>}</View>}
export function IconButton({icon,label,onPress}:{icon:React.ComponentProps<typeof Ionicons>['name'];label:string;onPress:()=>void}){return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s.circle}><Ionicons name={icon} size={21} color={colors.ink}/></Pressable>}
export function Badge({team,size=54}:{team:Team;size?:number}){
 const str=team.name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
 const v=[...team.name].reduce((a,c)=>a+c.charCodeAt(0),0)%4;
 const shades=[['#5557A7','#302D73'],['#287A9B','#11445F'],['#9A5997','#63376C'],['#BC724B','#753B3B']] as const;
 return <View style={{width:size,height:size,borderRadius:size/2,borderWidth:1,borderColor:'#FFFFFF',padding:4,backgroundColor:'#FFFFFFAA',shadowColor:shades[v][1],shadowOpacity:.13,shadowRadius:9,shadowOffset:{width:0,height:4},elevation:2}}><LinearGradient colors={shades[v]} style={{flex:1,borderRadius:size/2,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#FFFFFF77'}}><Text style={{color:'white',fontWeight:'800',fontSize:size*.28,letterSpacing:.4}}>{str||'XI'}</Text></LinearGradient></View>
}
export const MatchCard=React.memo(function MatchCard({match,precomputedState}:{match:Match;precomputedState?:ScoreState}){
 const state=precomputedState??derive(match),i=state.innings.at(-1),active=state.phase==='scoring';
 const status=state.phase==='completed'?'Completed':state.phase==='setup'?'Ready to start':state.phase==='innings-break'?(match.config.battingOnly?'Awaiting result':'Innings break'):'Live';
 return <Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/match/[id]',params:{id:match.config.id}})}>
 <View style={{borderWidth:1,borderColor:'#FFF',borderRadius:30,overflow:'hidden',backgroundColor:'#FFFFFF7A'}}>
 <LinearGradient colors={['#FFFFFF60','#F6E7FF38','#FFFFFF88']} start={{x:0,y:0}} end={{x:1,y:1}} style={{padding:16,gap:16}}>
   <View style={s.between}><View style={{flexDirection:'row',gap:5,alignItems:'center',paddingVertical:5,paddingHorizontal:9,backgroundColor:'#FFFFFFD9',borderRadius:20}}><View style={{height:7,width:7,borderRadius:4,backgroundColor:active?'#20A669':colors.accent}}/><Text style={{...s.status,color:active?colors.green:colors.sub}}>{status}</Text></View><Text style={{color:colors.sub,fontSize:12,fontWeight:'600'}}>{match.config.overs} overs · {match.config.initialTarget!==undefined?'Chase '+match.config.initialTarget:match.config.ground||'Local match'}</Text></View>
   <View style={s.row}>{match.config.teams.map((team,side)=>{const inn=state.innings.find(x=>x.batting===side);const total=recordedTotal(state,match.config,side as Side);const isBatting=active&&i?.batting===side;return <React.Fragment key={team.id}>{side===1&&<View style={{gap:3,alignItems:'center'}}><Text style={{fontSize:12,letterSpacing:1.4,color:colors.sub,fontWeight:'700'}}>VS</Text><View style={{height:34,width:1,backgroundColor:'#D5C4E6'}}/></View>}<View style={{alignItems:'center',gap:6,flex:1}}><Badge team={team} size={62}/><Text style={[s.team,{fontSize:14}]} numberOfLines={1}>{team.name}</Text><Text style={[s.score,{fontSize:36,color:isBatting?colors.ink:'#665774'}]}>{inn?`${inn.runs}/${inn.wickets}`:total??'—'}</Text><Text style={{fontSize:12,color:colors.sub}}>{inn?`${oversText(inn.balls)} overs`:total!==undefined?'Recorded total':'Yet to bat'}</Text></View></React.Fragment>})}</View>
   <View style={{height:1,backgroundColor:'#DDCFE8'}}/>
   <View style={s.between}><View style={{flex:1}}><Text style={{color:colors.ink,fontWeight:'700',fontSize:14}}>{state.result|| (i?'Open scorecard':'Start match')}</Text>{active&&i&&<Text style={{color:colors.sub,fontSize:12,marginTop:3}}>{match.config.initialTarget!==undefined?'Chase mode':'Innings '+state.innings.length} · {match.config.teams[i.batting].name} batting</Text>}</View><View style={{width:35,height:35,borderRadius:18,backgroundColor:'#FFFFFFD9',alignItems:'center',justifyContent:'center'}}><Ionicons name="arrow-forward" size={18} color={colors.ink}/></View></View>
 </LinearGradient></View></Pressable>;
});
export function Empty({title,detail}:{title:string;detail:string}){return <Card style={{alignItems:'center',paddingVertical:28}}><Ionicons name="clipboard-outline" size={36} color={colors.accent}/><Heading>{title}</Heading><Body muted>{detail}</Body></Card>}
export function Loading(){return <Screen scroll={false}><Skeleton/><Skeleton/><Skeleton/></Screen>}
export const s=StyleSheet.create({title:{fontSize:28,fontFamily:'PlusJakartaSans_800ExtraBold',letterSpacing:-1,color:colors.ink},heading:{fontSize:18,fontFamily:'PlusJakartaSans_600SemiBold',letterSpacing:-.4,color:colors.ink},body:{fontSize:15,color:colors.ink,lineHeight:21},label:{fontSize:14,fontWeight:'700',color:colors.ink},card:{backgroundColor:colors.card,borderColor:colors.line,borderWidth:1,borderRadius:26,padding:16,gap:14},row:{flexDirection:'row',alignItems:'center',gap:12},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},actionBase:{borderRadius:24,overflow:'hidden'},actionInner:{minHeight:52,paddingHorizontal:12,paddingVertical:13,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9},actionText:{color:'white',fontWeight:'700',fontSize:15},secondary:{backgroundColor:'rgba(255,255,255,0.7)',borderColor:'#fff',borderWidth:1},secondaryText:{fontSize:15,fontWeight:'700',color:colors.ink},field:{backgroundColor:'rgba(255,255,255,.72)',borderColor:'#fff',borderWidth:1,borderRadius:17,fontSize:16,color:colors.ink,padding:14,minHeight:50},chip:{backgroundColor:'rgba(255,255,255,.73)',paddingHorizontal:16,paddingVertical:10,borderRadius:20},circle:{width:44,height:44,borderRadius:22,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'},status:{fontWeight:'700',fontSize:12},score:{fontSize:31,fontWeight:'800',color:colors.ink,letterSpacing:-1},team:{fontSize:13,fontWeight:'700',color:colors.ink,textAlign:'center'}});
