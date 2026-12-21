import {useRef,useState} from 'react';
import {ImageBackground,Platform,Text,View} from 'react-native';
import {router} from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import {LinearGradient} from 'expo-linear-gradient';
import {BrandLockup} from '../components/Brand';
import {Action,Body,Card,Field,Heading,Loading,Screen} from '../components/ui';
import {useTheme} from '../lib/theme';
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
 const {palette}=useTheme();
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
  <ImageBackground source={require('../../assets/onboarding-cricket.jpg')} resizeMode="cover" accessibilityLabel="Local cricket player batting at sunset" imageStyle={{borderRadius:28,width:"100%",height:"100%"}} style={{height:242,width:"100%",overflow:'hidden',borderRadius:28,justifyContent:'flex-end'}}>
   <LinearGradient colors={['#1B102B00','#21152F40','#21152FE8']} locations={[0,.52,1]} style={{minHeight:242,padding:19,justifyContent:'flex-end',gap:7}}>
    <Text accessibilityRole="header" style={{fontFamily:'PlusJakartaSans_800ExtraBold',color:'white',fontSize:28,lineHeight:34,letterSpacing:-1,maxWidth:236}}>Your game.{'\n'}Your scorecard.</Text>
    <Text style={{color:'#F2E6FF',fontSize:13,lineHeight:19,maxWidth:250}}>Score every ball. Keep your cricket story.</Text>
   </LinearGradient>
  </ImageBackground>
  <View style={{flexDirection:'row',gap:7}}>{benefits.map(b=><View key={b.title} style={{flex:1,backgroundColor:palette.card,borderColor:palette.cardBorder,borderWidth:1,borderRadius:17,padding:11,alignItems:'center',gap:6}}><Ionicons name={b.icon} size={21} color={palette.accent}/><Text style={{fontSize:11,fontWeight:'700',color:palette.ink,textAlign:'center'}}>{b.title}</Text></View>)}</View>
  <Card><Heading>Let’s get started</Heading><Field label="Your name (optional)" value={name} onChangeText={setName} maxLength={70} placeholder="Enter your name" editable={!busy}/>
   {!session&&<Action label={signingIn?'Connecting…':'Continue with Google'} icon="logo-google" disabled={busy||loading||!configured||signingIn} onPress={()=>void google()}/>}
   <Action label={session?'Continue to Pitchmate':'Continue offline'} icon={session?'arrow-forward':'phone-portrait-outline'} secondary={!session&&configured} disabled={busy||signingIn} onPress={()=>void continueLocal()}/>
   <Body muted>{session?'Your local matches stay on this device.':'No account needed for local scoring. Sign in anytime for teams and shared matches.'}</Body>
  </Card>
 </Screen>;
}
