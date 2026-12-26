import {pendingGuestLink,setGuestLink} from '../lib/guest-tournament-link';
import {useEffect,useState} from 'react';
import {Platform,View,ActivityIndicator} from 'react-native';
import {router,useLocalSearchParams} from 'expo-router';
import {useCloud} from '../lib/cloud';
import {Action,Body,Card,Screen} from '../components/ui';
import {BrandLockup} from '../components/Brand';
import {useTheme} from '../lib/theme';

export default function AuthCallback(){
 const {palette}=useTheme();
 const {session,loading,signingIn,completeNativeSignIn}=useCloud();
 const params=useLocalSearchParams<{code?:string;error?:string;error_code?:string}>();
 const [failure,setFailure]=useState(false),[pending,setPending]=useState(Platform.OS!=='web'&&typeof params.code==='string');
 useEffect(()=>{if(Platform.OS==='web'||session||typeof params.code!=='string'||params.error||params.error_code)return;let alive=true;void completeNativeSignIn(params.code).then(()=>{if(alive)setPending(false)}).catch(()=>{if(alive){setPending(false);setFailure(true)}});return()=>{alive=false}},[params.code,params.error,params.error_code,session,completeNativeSignIn]);
 useEffect(()=>{
  if(params.error||params.error_code){if(pendingGuestLink())setGuestLink();return}
  if(!session)return;
  const deletion=Platform.OS==='web'&&sessionStorage.getItem('pitchmate:delete-return')==='1';
  if(deletion)sessionStorage.removeItem('pitchmate:delete-return');
  const link=pendingGuestLink();
  if(link&&!deletion)router.replace({pathname:'/tournaments/manage',params:{local:'1',area:'tools',id:link.id}});
  else router.replace(deletion?'/delete-account':'/(tabs)/profile');
 },[session,params.error,params.error_code]);
 const failed=failure||!!params.error||!!params.error_code;
 const working=!failed&&(loading||signingIn||pending);
 return <Screen scroll={false}><View style={{flex:1,justifyContent:'center',gap:20}}><Card style={{alignItems:'center',paddingVertical:28}}><BrandLockup large/>{working&&<ActivityIndicator size="large" color={palette.accent}/>}<Body>{working?'Completing Google sign-in…':failed?'Google sign-in was not completed. Return to your profile and try again.':session?'Signed in successfully.':'Return to your profile to retry Google sign-in.'}</Body>{!working&&<Action label="Go to profile" onPress={()=>router.replace('/(tabs)/profile')}/>}</Card></View></Screen>
}
