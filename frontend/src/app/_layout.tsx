import {useEffect} from 'react';
import {Stack} from 'expo-router';
import {StatusBar} from 'expo-status-bar';
import {useFonts} from 'expo-font';
import {PlusJakartaSans_400Regular} from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import {PlusJakartaSans_600SemiBold} from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import {PlusJakartaSans_800ExtraBold} from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import * as SplashScreen from 'expo-splash-screen';
import {CloudProvider} from '../lib/cloud';
import {BackupProvider} from '../lib/backup';
import {DataProvider} from '../lib/data';
import {FeedbackProvider} from '../components/Feedback';
import {ShareStudioProvider} from '../lib/share-studio';
void SplashScreen.preventAutoHideAsync().catch(()=>{});
SplashScreen.setOptions({duration:320,fade:true});
export default function Root(){
 const [loaded,error]=useFonts({PlusJakartaSans_400Regular,PlusJakartaSans_600SemiBold,PlusJakartaSans_800ExtraBold});
 useEffect(()=>{if(loaded||error)void SplashScreen.hideAsync().catch(()=>{})},[loaded,error]);
 if(!loaded&&!error)return null;
 return <CloudProvider><DataProvider><BackupProvider><FeedbackProvider><ShareStudioProvider><StatusBar style="dark"/><Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:'#F1E8FF'}}}/></ShareStudioProvider></FeedbackProvider></BackupProvider></DataProvider></CloudProvider>
}
