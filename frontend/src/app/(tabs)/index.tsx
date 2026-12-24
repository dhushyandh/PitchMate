import {CricketArt} from '../../components/CricketArt';
import {View,Text,Pressable} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {BrandLockup} from '../../components/Brand';
import {SharedList} from '../../components/SharedList';
import {router,useFocusEffect} from 'expo-router';
import {useCallback,useMemo,useRef} from 'react';
import {useCloud} from '../../lib/cloud';
import {shouldShowWelcome} from '../../lib/preferences';
import {derive} from '../../../../shared/scoring-engine/index';
import {recentMatches} from '../../lib/recent';
import {useData} from '../../lib/data';
import {Action,Body,Card,Heading,IconButton,Loading,MatchCard,Screen,Title,s} from '../../components/ui';
import {useTheme} from '../../lib/theme';
export default function Home(){
 const {recoveryCount,data,ready,error}=useData();
 const {palette}=useTheme();
 const {session,loading}=useCloud();
 const offerShown=useRef(false);
 useFocusEffect(useCallback(()=>{
  if(ready&&!loading&&!offerShown.current&&shouldShowWelcome(data.preferences,data,!!session)){
   const timer=setTimeout(()=>{offerShown.current=true;router.push('/onboarding')},0);
   return()=>clearTimeout(timer);
  }
 },[ready,loading,data,session]));
 const summaries=useMemo(()=>recentMatches(data.matches).map(match=>({match,state:derive(match)})),[data.matches]);
 if(error)return <Screen><Title>Storage unavailable</Title><Body>{error}</Body></Screen>;
 if(!ready)return <Loading/>;
 const ongoing=summaries.filter(m=>m.state.phase!=='completed');
 const recent=summaries.filter(m=>m.state.phase==='completed').slice(0,3);
 return <Screen>
 {!recoveryCount&&data.backup.restoring&&!data.backup.enabled&&<Card><Heading>Cloud backup paused</Heading><Body>Sync was interrupted. Your local scorecards are available. Review them before reconnecting.</Body><Action secondary label="Review backup" onPress={()=>router.push('/backup')}/></Card>}
 {recoveryCount>0&&<Card><Heading>Backup paused for recovery</Heading><Body>{recoveryCount} saved {recoveryCount===1?'match is':'matches are'} unreadable. The original data is still on this device. You can keep scoring other matches. Do not clear storage.</Body></Card>}
 <View style={s.between}><BrandLockup/><IconButton label="Profile" icon="person-outline" onPress={()=>router.push('/(tabs)/profile')}/></View>
 <View style={{gap:5,marginTop:1}}><Body muted>{new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'})}</Body><Title>{data.name?'Hey, '+data.name+'!':'Ready to play?'}</Title>{!data.matches.length&&!data.sharedMatches.length&&<Body muted>Every ball. Every story.</Body>}</View>
 <View style={s.row}><View style={{flex:1}}><Action label="Create match" icon="add" onPress={()=>router.push('/create-match')}/></View><View style={{flex:1}}><Action label="Join match" icon="qr-code-outline" secondary onPress={()=>router.push('/join')}/></View></View>
 <Pressable accessibilityRole="button" accessibilityLabel="Tournaments" onPress={()=>router.push('/tournaments')}><Card style={{padding:14}}><View style={s.row}><CricketArt kind="ground" size={66}/><View style={{flex:1,gap:3}}><Heading>Tournaments</Heading><Body muted>{data.tournaments.length?'Fixtures, standings and results':'Create fixtures and track your local league'}</Body></View><Ionicons name="chevron-forward" size={20} color={palette.accent}/></View></Card></Pressable>
 <View style={s.between}><Heading>Live matches{ongoing.length?' ('+ongoing.length+')':''}</Heading><Pressable onPress={()=>router.push('/(tabs)/matches')}><Text style={{color:palette.accent,fontSize:13,fontWeight:'600'}}>See all</Text></Pressable></View>
 {ongoing.length?ongoing.slice(0,6).map(m=><MatchCard key={m.match.config.id} match={m.match} precomputedState={m.state}/>):<Card><Body muted>No matches in progress. Create or join one above.</Body></Card>}
 <SharedList compact/>
 <View style={s.between}><Heading>Recent matches</Heading><Pressable onPress={()=>router.push('/(tabs)/matches')}><Text style={{color:palette.accent,fontSize:13,fontWeight:'600'}}>See all</Text></Pressable></View>
 {recent.length?recent.map(m=><MatchCard key={m.match.config.id} match={m.match} precomputedState={m.state}/>):<Card style={{gap:10}}><View style={s.row}><View style={{width:38,height:38,borderRadius:19,backgroundColor:palette.chipBg,alignItems:'center',justifyContent:'center'}}><Ionicons name="time-outline" size={20} color={palette.accent}/></View><View style={{flex:1}}><Text style={[s.label,{color:palette.ink}]}>No completed matches yet</Text><Body muted>Finished scorecards will appear here.</Body></View></View></Card>}
 </Screen>;
}
