import {View,Text,Pressable} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {BrandLockup} from '../../components/Brand';
import {SharedList} from '../../components/SharedList';
import {router,useFocusEffect} from 'expo-router';
import {useCallback,useMemo,useRef} from 'react';
import {useCloud} from '../../lib/cloud';
import {shouldShowWelcome} from '../../lib/preferences';
import {derive} from '../../../../shared/scoring-engine/index';
import {useData} from '../../lib/data';
import {Action,Body,Card,Empty,Heading,IconButton,Loading,MatchCard,Screen,Title,s,colors} from '../../components/ui';
export default function Home(){
 const {data,ready,error}=useData();
 const {session,loading}=useCloud();
 const offerShown=useRef(false);
 useFocusEffect(useCallback(()=>{
  if(ready&&!loading&&!offerShown.current&&shouldShowWelcome(data.preferences,data,!!session)){
   const timer=setTimeout(()=>{offerShown.current=true;router.push('/onboarding')},0);
   return()=>clearTimeout(timer);
  }
 },[ready,loading,data,session]));
 const summaries=useMemo(()=>data.matches.map(match=>({match,state:derive(match)})),[data.matches]);
 if(error)return <Screen><Title>Storage unavailable</Title><Body>{error}</Body></Screen>;
 if(!ready)return <Loading/>;
 const ongoing=summaries.filter(m=>m.state.phase!=='completed');
 const recent=summaries.filter(m=>m.state.phase==='completed').slice(0,3);
 return <Screen>
 <View style={s.between}><BrandLockup/><IconButton label="Profile" icon="person-outline" onPress={()=>router.push('/(tabs)/profile')}/></View>
 <View style={{gap:5,marginTop:1}}><Body muted>{new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</Body><Title>{data.name?'Hey, '+data.name+'!':'Ready to play?'}</Title>{!data.matches.length&&!data.sharedMatches.length&&<Body muted>Every ball. Every story.</Body>}</View>
 <View style={s.row}><View style={{flex:1}}><Action label="Create match" icon="add" onPress={()=>router.push('/create-match')}/></View><View style={{flex:1}}><Action label="Join match" icon="qr-code-outline" secondary onPress={()=>router.push('/join')}/></View></View>
 <View style={s.between}><Heading>Live matches{ongoing.length?' ('+ongoing.length+')':''}</Heading><Pressable onPress={()=>router.push('/(tabs)/matches')}><Text style={{color:colors.accent,fontSize:13,fontWeight:'600'}}>See all</Text></Pressable></View>
 {ongoing.length?ongoing.slice(0,6).map(m=><MatchCard key={m.match.config.id} match={m.match} precomputedState={m.state}/>):<Empty title="No active matches" detail="Create your first match to start scoring."/>}
 <SharedList compact/>
 <View style={s.between}><Heading>Recent matches</Heading><Pressable onPress={()=>router.push('/(tabs)/matches')}><Text style={{color:colors.accent,fontSize:13,fontWeight:'600'}}>See all</Text></Pressable></View>
 {recent.length?recent.map(m=><MatchCard key={m.match.config.id} match={m.match} precomputedState={m.state}/>):<Card style={{gap:10}}><View style={s.row}><View style={{width:38,height:38,borderRadius:19,backgroundColor:'#FFFFFFB0',alignItems:'center',justifyContent:'center'}}><Ionicons name="time-outline" size={20} color={colors.accent}/></View><View style={{flex:1}}><Text style={s.label}>No completed matches yet</Text><Body muted>Finished scorecards will appear here.</Body></View></View></Card>}
 </Screen>;
}
