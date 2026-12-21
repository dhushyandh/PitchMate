import {useRef,useState} from 'react';
import {Platform,Text,View} from 'react-native';
import {router} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {BrandLockup} from '../components/Brand';
import {Action,Body,Card,Field,Heading,Loading,Screen,colors,s} from '../components/ui';
import {useFeedback} from '../components/Feedback';
import {useCloud} from '../lib/cloud';
import {useData} from '../lib/data';

const benefits=[
 {icon:'flash-outline',title:'Score every ball',detail:'Fast, simple scoring, even without internet.'},
 {icon:'people-outline',title:'One shared scorecard',detail:'Two representatives, automatic innings handover.'},
 {icon:'stats-chart-outline',title:'Build your cricket record',detail:'Join teams and track verified performances.'},
] as const;

export default function Onboarding(){
 const {data,ready,error,commit}=useData();
 const {configured,session,loading,signIn,signingIn}=useCloud();
 const {notify}=useFeedback();
 const [draft,setName]=useState<string|null>(null),[busy,setBusy]=useState(false);
 const name=draft??data.name;
 const lock=useRef(false);
 const goHome=()=>{if(router.canGoBack())router.back();else router.replace('/(tabs)')};
 async function saveWelcome(){
  await commit(d=>({...d,name:name.trim()||d.name,preferences:{...d.preferences,welcomeSeen:true}}));
 }
 async function continueLocal(){
  if(lock.current)return;
  lock.current=true;setBusy(true);
  try{await saveWelcome();goHome()}catch{notify({title:'Could not save setup',detail:'Try again to keep your preferences.',tone:'error'})}
  finally{lock.current=false;setBusy(false)}
 }
 async function google(){
  if(lock.current)return;
  lock.current=true;setBusy(true);
  try{
   // Web redirects; persist before leaving. Native Android/iOS present the existing account chooser.
   if(Platform.OS==='web')await saveWelcome();
   const result=await signIn();
   if(result==='signed-in'){await saveWelcome();goHome()}
   else if(result==='cancelled')notify({title:'Sign-in cancelled',detail:'You can continue offline and sign in later.',tone:'info'});
  }catch(e){notify({title:'Sign in failed',detail:e instanceof Error?e.message:'Try again from your profile.',tone:'error'})}
  finally{lock.current=false;setBusy(false)}
 }
 if(!ready&&!error)return <Loading/>;
 if(error)return <Screen><BrandLockup large/><Body>{error}</Body><Action label="Back" secondary onPress={goHome}/></Screen>;
 return <Screen compact>
  <View style={{alignItems:'center',paddingTop:16,paddingBottom:7}}><BrandLockup large/></View>
  <LinearGradient colors={['#302342','#664792','#9864BB']} start={{x:0,y:0}} end={{x:1,y:1}} style={{borderRadius:30,padding:23,gap:14,overflow:'hidden'}}>
   <View style={{width:54,height:54,borderRadius:19,backgroundColor:'#FFFFFF24',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#FFFFFF66'}}><Ionicons name="trophy-outline" size={29} color="#F4D9FF"/></View>
   <Text accessibilityRole="header" style={{fontFamily:'PlusJakartaSans_800ExtraBold',color:'white',fontSize:30,lineHeight:37,letterSpacing:-1}}>Your game.{'\n'}Your scorecard.</Text>
   <Text style={{color:'#F2E6FF',fontSize:14,lineHeight:21}}>From the first ball to the final result, keep local cricket simple.</Text>
  </LinearGradient>
  <Card style={{gap:16}}>{benefits.map(b=><View key={b.title} style={s.row}><View style={{width:43,height:43,borderRadius:15,backgroundColor:'#EBDDF9',alignItems:'center',justifyContent:'center'}}><Ionicons name={b.icon} size={22} color={colors.accent}/></View><View style={{flex:1,gap:2}}><Text style={s.label}>{b.title}</Text><Text style={{color:colors.sub,fontSize:12,lineHeight:17}}>{b.detail}</Text></View></View>)}</Card>
  <Card><Heading>Let’s get started</Heading><Field label="Your name (optional)" value={name} onChangeText={setName} maxLength={70} placeholder="Enter your name" editable={!busy}/>
   {!session&&<Action label={signingIn?'Connecting…':'Continue with Google'} icon="logo-google" disabled={busy||loading||!configured||signingIn} onPress={()=>void google()}/>}
   <Action label={session?'Continue to Pitchmate':'Continue offline'} icon={session?'arrow-forward':'phone-portrait-outline'} secondary={!session&&configured} disabled={busy||signingIn} onPress={()=>void continueLocal()}/>
   <Body muted>{session?'Your local matches stay on this device.':'No account needed for local scoring. Sign in anytime for teams and shared matches.'}</Body>
  </Card>
 </Screen>;
}
