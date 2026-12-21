import {View,Text,Pressable} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import {router} from 'expo-router';
import {Badge,colors,s} from './ui';
import type {ReactNode} from 'react';
import {oversText,recordedTotal,type Match,type ScoreState,type Side} from '../../../shared/scoring-engine/index';
import {lastActivity} from '../lib/recent';

export function Panel({children}:{children:ReactNode}){
 return <LinearGradient colors={['#251736','#49246C','#663798']} start={{x:0,y:0}} end={{x:1,y:1}} style={{borderRadius:26,overflow:'hidden',padding:18,gap:16}}>
 <View pointerEvents="none" style={{position:'absolute',right:-68,top:-98,transform:[{rotate:'-25deg'}]}}>
 {[0,1,2,3,4].map(n=><View key={n} style={{position:'absolute',right:0,top:n*13,width:180+n*26,height:205,borderWidth:1,borderColor:'#E0BEFF2D',borderRadius:110}}/>)}
 </View>{children}</LinearGradient>
}
export function Kicker({children}:{children:ReactNode}){return <Text style={{fontSize:11,fontWeight:'700',letterSpacing:1.5,color:'#E1C4FF'}}>{children}</Text>}
export function WhiteStats({items}:{items:[string,number|string][]}){
 return <View style={{flexDirection:'row',paddingTop:12,borderTopColor:'#FFFFFF34',borderTopWidth:1}}>{items.map(([key,v])=><View key={key} style={{flex:1,gap:3}}><Text adjustsFontSizeToFit numberOfLines={1} style={{fontSize:23,fontWeight:'800',letterSpacing:-.6,color:'#FFF'}}>{v}</Text><Text style={{fontSize:12,color:'#EBDAFF'}}>{key}</Text></View>)}</View>
}
export function RecentRow({match,state}:{match:Match;state:ScoreState}){
 const live=state.phase==='scoring';
 return <Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/match/[id]',params:{id:match.config.id}})} style={({pressed})=>[s.card,{gap:10,opacity:pressed?.7:1}]}>
 <View style={s.between}><Text style={{fontSize:12,fontWeight:'700',color:live?colors.green:colors.accent}}>{live?'●  Live':state.phase==='completed'?'Completed':state.phase==='setup'?'Upcoming':'Innings break'}</Text>
 <Text style={{color:colors.sub,fontSize:12}}>{new Date(lastActivity(match)).toLocaleDateString('en-IN',{day:'numeric',month:'short'})} · {match.config.overs} {match.config.overs===1?'over':'overs'}</Text></View>
 {match.config.teams.map((t,n)=>{
 const i=state.innings.find(x=>x.batting===n);
 return <View style={[s.row,{gap:9}]} key={t.id}><Badge team={t} size={40}/><Text numberOfLines={1} style={[s.label,{flex:1}]}>{t.name}</Text>
 {i&&<Text style={{fontSize:12,color:colors.sub}}>{oversText(i.balls)} ov</Text>}
 <Text style={{fontWeight:'800',color:colors.ink,fontSize:20}}>{i?i.runs+'/'+i.wickets:recordedTotal(state,match.config,n as Side)??'—'}</Text></View>
 })}
 <View style={[s.between,{borderTopWidth:1,borderColor:'#E5DBF0',paddingTop:10}]}><Text style={{flex:1,color:colors.accent,fontSize:13,fontWeight:'700'}}>{state.result?.replace(/(^| )1 (run|wicket)\(s\)/,'$11 $2').replace('(s)','s')||(live?'Resume scoring':state.phase==='setup'?'Start match':'Continue match')}</Text><Ionicons name="arrow-forward" color={colors.accent} size={18}/></View>
 </Pressable>
}
