import {Panel,Kicker,WhiteStats} from '../components/Highlights';
import {useRef,useState,type ComponentProps} from 'react';
import {Platform,Pressable,Switch,Text,View} from 'react-native';
import {router} from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import Ionicons from '@expo/vector-icons/Ionicons';
import {Action,Back,Body,Card,Heading,Loading,Screen,s} from '../components/ui';
import {BrandLockup} from '../components/Brand';
import {useFeedback} from '../components/Feedback';
import {useCloud} from '../lib/cloud';
import {useData} from '../lib/data';
import {useTheme} from '../lib/theme';
import type {Preferences,ThemeMode} from '../lib/preferences';

type Icon=ComponentProps<typeof Ionicons>['name'];

function Leading({icon}:{icon:Icon}){
 const {palette}=useTheme();
 return <View style={{width:40,height:40,borderRadius:14,backgroundColor:palette.accentSoft,alignItems:'center',justifyContent:'center'}}><Ionicons name={icon} color={palette.accent} size={21}/></View>;
}

function ToggleRow({icon,label,detail,value,disabled,onChange}:{icon:Icon;label:string;detail:string;value:boolean;disabled:boolean;onChange:(v:boolean)=>void}){
 const {palette}=useTheme();
 return <View style={[s.row,{minHeight:54}]}><Leading icon={icon}/><View style={{flex:1,gap:3}}><Text style={[s.label,{color:palette.ink}]}>{label}</Text><Text style={{fontSize:12,lineHeight:17,color:palette.sub}}>{detail}</Text></View><Switch accessibilityLabel={label} accessibilityHint={detail} value={value} disabled={disabled} onValueChange={onChange} trackColor={{false:palette.divider,true:palette.accent}} thumbColor="#FFF"/></View>;
}

function LinkRow({icon,label,detail,onPress}:{icon:Icon;label:string;detail:string;onPress:()=>void}){
 const {palette}=useTheme();
 return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({pressed})=>[s.row,{minHeight:52,opacity:pressed ? .65 : 1}]}><Leading icon={icon}/><View style={{flex:1,gap:3}}><Text style={[s.label,{color:palette.ink}]}>{label}</Text><Text style={{color:palette.sub,fontSize:12,lineHeight:17}}>{detail}</Text></View><Ionicons name="chevron-forward" size={17} color={palette.sub}/></Pressable>;
}

function Line(){
 const {palette}=useTheme();
 return <View style={{height:1,backgroundColor:palette.divider}}/>;
}

const themeOptions:{value:ThemeMode;label:string;icon:Icon}[]=[
 {value:'system',label:'System',icon:'phone-portrait-outline'},
 {value:'light',label:'Light',icon:'sunny-outline'},
 {value:'dark',label:'Dark',icon:'moon-outline'}
];

export default function Settings(){
 const {data,ready,error,commit}=useData();
 const {session,signOut}=useCloud();
 const {notify}=useFeedback();
 const {palette}=useTheme();
 const [busy,setBusy]=useState(false),[checkingUpdate,setCheckingUpdate]=useState(false),[confirm,setConfirm]=useState(false);
 const lock=useRef(false);

 async function checkForUpdates(){
  if(checkingUpdate)return;
  if(__DEV__||Platform.OS==='web'||!Updates.isEnabled){
   notify({title:'Up to date',detail:'Over-the-air updates run in installed preview and production APKs.',tone:'info',icon:'cloud-done-outline'});
   return;
  }
  setCheckingUpdate(true);
  try{
   const result=await Updates.checkForUpdateAsync();
   if(!result.isAvailable){
    notify({title:'You are up to date',detail:`Pitchmate v${Constants.expoConfig?.version??''} is the latest version.`,tone:'success',icon:'checkmark-circle-outline'});
    return;
   }
   notify({title:'Downloading update…',detail:'Fetching the latest improvements in the background.',tone:'info',icon:'cloud-download-outline'});
   await Updates.fetchUpdateAsync();
   notify({
    title:'Update ready',
    detail:'Restart Pitchmate to apply the update.',
    tone:'success',
    icon:'refresh-circle-outline',
    action:{label:'Restart',onPress:()=>void Updates.reloadAsync()}
   });
  }catch{
   notify({title:'Update check failed',detail:'Check your internet connection and try again.',tone:'warning',icon:'cloud-offline-outline'});
  }finally{
   setCheckingUpdate(false);
  }
 }

 async function change(key:Exclude<keyof Preferences,'welcomeSeen'|'theme'>,value:boolean){
  if(lock.current)return;lock.current=true;setBusy(true);
  try{await commit(d=>({...d,preferences:{...d.preferences,[key]:value}}))}
  catch{notify({title:'Setting not saved',detail:'Try again.',tone:'error'})}
  finally{lock.current=false;setBusy(false)}
 }

 async function changeTheme(theme:ThemeMode){
  if(lock.current)return;lock.current=true;setBusy(true);
  try{await commit(d=>({...d,preferences:{...d.preferences,theme}}))}
  catch{notify({title:'Theme not saved',detail:'Try again.',tone:'error'})}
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

  <Heading>Appearance</Heading>
  <Card style={{gap:12}}>
   <View style={s.row}>
    <Leading icon="color-palette-outline"/>
    <View style={{flex:1,gap:2}}>
     <Text style={[s.label,{color:palette.ink}]}>Theme</Text>
     <Text style={{fontSize:12,lineHeight:17,color:palette.sub}}>Match your phone or pick light or midnight lavender.</Text>
    </View>
   </View>
   <View style={{flexDirection:'row',gap:8,padding:4,borderRadius:18,backgroundColor:palette.chipBg,borderWidth:1,borderColor:palette.divider}}>
    {themeOptions.map(opt=>{
     const selected=(p.theme??'system')===opt.value;
     return (
      <Pressable
       key={opt.value}
       accessibilityRole="button"
       accessibilityState={{selected}}
       disabled={busy}
       onPress={()=>void changeTheme(opt.value)}
       style={{
        flex:1,
        minHeight:42,
        borderRadius:14,
        flexDirection:'row',
        alignItems:'center',
        justifyContent:'center',
        gap:6,
        backgroundColor:selected?palette.accent:'transparent'
       }}
      >
       <Ionicons name={opt.icon} size={17} color={selected?'#FFFFFF':palette.ink}/>
       <Text style={{fontSize:13,fontWeight:'700',color:selected?'#FFFFFF':palette.ink}}>{opt.label}</Text>
      </Pressable>
     );
    })}
   </View>
  </Card>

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
   <LinkRow icon="shield-checkmark-outline" label="Data & account" detail="Understand local and shared match records" onPress={()=>router.push('/data-info')}/><Line/><LinkRow icon="trash-outline" label="Delete account" detail="Request permanent removal of your online account" onPress={()=>router.push('/delete-account')}/>
  </Card>
  <Card>
   <LinkRow
    icon={checkingUpdate?'sync-outline':'cloud-download-outline'}
    label={checkingUpdate?'Checking for updates…':'Check for updates'}
    detail={`Installed version ${Constants.expoConfig?.version??'Unknown'}`}
    onPress={()=>void checkForUpdates()}
   />
  </Card>
  <View style={{alignItems:'center',gap:7,paddingVertical:14}}><BrandLockup/><Text style={{fontSize:12,color:palette.sub}}>Version {Constants.expoConfig?.version??'Unknown'}</Text></View>
 </Screen>;
}
