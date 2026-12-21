import {Panel,Kicker,WhiteStats} from '../components/Highlights';
import {useRef,useState,type ComponentProps} from 'react';
import {Platform,Pressable,Switch,Text,View} from 'react-native';
import {router} from 'expo-router';
import Constants from 'expo-constants';
import Ionicons from '@expo/vector-icons/Ionicons';
import {Action,Back,Body,Card,Heading,Loading,Screen,colors,s} from '../components/ui';
import {BrandLockup} from '../components/Brand';
import {useFeedback} from '../components/Feedback';
import {useCloud} from '../lib/cloud';
import {useData} from '../lib/data';
import type {Preferences} from '../lib/preferences';

type Icon=ComponentProps<typeof Ionicons>['name'];
function Leading({icon}:{icon:Icon}){return <View style={{width:40,height:40,borderRadius:14,backgroundColor:'#EBDEF8',alignItems:'center',justifyContent:'center'}}><Ionicons name={icon} color={colors.accent} size={21}/></View>}
function ToggleRow({icon,label,detail,value,disabled,onChange}:{icon:Icon;label:string;detail:string;value:boolean;disabled:boolean;onChange:(v:boolean)=>void}){
 return <View style={[s.row,{minHeight:54}]}><Leading icon={icon}/><View style={{flex:1,gap:3}}><Text style={s.label}>{label}</Text><Text style={{fontSize:12,lineHeight:17,color:colors.sub}}>{detail}</Text></View><Switch accessibilityLabel={label} accessibilityHint={detail} value={value} disabled={disabled} onValueChange={onChange} trackColor={{false:'#CFC3D8',true:'#9866C9'}} thumbColor="#FFF"/></View>
}
function LinkRow({icon,label,detail,onPress}:{icon:Icon;label:string;detail:string;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>[s.row,{minHeight:52,opacity:pressed ? .65 : 1}]}><Leading icon={icon}/><View style={{flex:1,gap:3}}><Text style={s.label}>{label}</Text><Text style={{color:colors.sub,fontSize:12,lineHeight:17}}>{detail}</Text></View><Ionicons name="chevron-forward" size={17} color={colors.sub}/></Pressable>
}
function Line(){return <View style={{height:1,backgroundColor:'#E0D2E9'}}/>}

export default function Settings(){
 const {data,ready,error,commit}=useData();
 const {session,signOut}=useCloud();
 const {notify}=useFeedback();
 const [busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false);
 const lock=useRef(false);
 async function change(key:Exclude<keyof Preferences,'welcomeSeen'>,value:boolean){
  if(lock.current)return;lock.current=true;setBusy(true);
  try{await commit(d=>({...d,preferences:{...d.preferences,[key]:value}}))}
  catch{notify({title:'Setting not saved',detail:'Try again.',tone:'error'})}
  finally{lock.current=false;setBusy(false)}
 }
 async function leave(){
  if(lock.current)return;lock.current=true;setBusy(true);
  try{await signOut();setConfirm(false);notify({title:'Signed out',detail:'Your local scorecards are still available.',tone:'success'})}
  catch(e){notify({title:'Sign out failed',detail:e instanceof Error?e.message:'Try again.',tone:'error'})}
  finally{lock.current=false;setBusy(false)}
 }
 if(error)return <Screen><Back title="Settings"/><Body>{error}</Body></Screen>;
 if(!ready)return <Loading/>;
 const p=data.preferences;
 return <Screen compact><Back title="Settings"/>
  <Panel><Kicker>{session?'CONNECTED ACCOUNT':'ON THIS DEVICE'}</Kicker>
   <View style={s.row}><Leading icon={session?'person-circle-outline':'phone-portrait-outline'}/><View style={{flex:1,gap:3}}><Text style={{fontSize:21,fontWeight:'700',color:'white'}}>{data.name||session?.user.email||'Local scoring'}</Text><Text style={{fontSize:13,color:'#EEDFFB'}}>{session?'Signed in with Google':'Offline scoring available'}</Text></View></View>
   <WhiteStats items={[[ 'Matches',data.matches.length],['Squads',data.teams.length],['Tournaments',data.tournaments.length]]}/>
  </Panel>
  <Card>
   {session?<>{confirm?<><Body>Sign out of your Google account? Local matches and teams will stay on this device.</Body><View style={s.row}><View style={{flex:1}}><Action label="Cancel" secondary disabled={busy} onPress={()=>setConfirm(false)}/></View><View style={{flex:1}}><Action label={busy?'Signing out…':'Sign out'} disabled={busy} onPress={()=>void leave()}/></View></View></>:<Action label="Sign out" icon="log-out-outline" secondary onPress={()=>setConfirm(true)}/>}</>:<Action label="Profile & sign-in" icon="person-outline" secondary onPress={()=>router.navigate('/(tabs)/profile')}/>}
  <Line/><LinkRow icon="cloud-outline" label="Cloud backup" detail="Sync local scorecards and recover on another phone" onPress={()=>router.push('/backup')}/></Card>
  <Heading>Scoring</Heading>
  <Card style={{gap:12}}>
   <ToggleRow icon="notifications-outline" label="Scoring highlights" detail="Show milestones, wickets and over summaries." disabled={busy} value={p.scoringHighlights} onChange={v=>void change('scoringHighlights',v)}/><Line/>
   <ToggleRow icon="trophy-outline" label="Automatic celebrations" detail="Show the victory screen when a live match ends." disabled={busy} value={p.autoCelebrations} onChange={v=>void change('autoCelebrations',v)}/>
   {Platform.OS==='android'&&<><Line/><ToggleRow icon="phone-portrait-outline" label="Scoring vibration" detail="A short vibration after each saved delivery." disabled={busy} value={p.scoringVibration} onChange={v=>void change('scoringVibration',v)}/></>}
  </Card>

  <Heading>Help & support</Heading>
  <Card style={{gap:12}}>
   <LinkRow icon="chatbubbles-outline" label="Support" detail="Troubleshoot or share an issue" onPress={()=>router.push('/support')}/><Line/>
   <LinkRow icon="book-outline" label="Getting started" detail="See how Pitchmate works" onPress={()=>router.push('/onboarding')}/><Line/>
   <LinkRow icon="help-circle-outline" label="Scoring guide" detail="Offline matches, teams and innings handover" onPress={()=>router.push('/help')}/>
  </Card>
  <Heading>Privacy & information</Heading>
  <Card>
   <LinkRow icon="lock-closed-outline" label="Privacy policy" detail="What stays local and what gets shared" onPress={()=>router.push('/privacy')}/><Line/>
   <LinkRow icon="document-text-outline" label="Terms & conditions" detail="Scoring, access and fair use" onPress={()=>router.push('/terms')}/><Line/>
   <LinkRow icon="information-circle-outline" label="About Pitchmate" detail="App information and version" onPress={()=>router.push('/about')}/><Line/>
   <LinkRow icon="shield-checkmark-outline" label="Data & account" detail="Understand local and shared match records" onPress={()=>router.push('/data-info')}/>
  </Card>
  <View style={{alignItems:'center',gap:7,paddingVertical:14}}><BrandLockup/><Text style={{fontSize:12,color:colors.sub}}>Version {Constants.expoConfig?.version??'Unknown'}</Text></View>
 </Screen>;
}
