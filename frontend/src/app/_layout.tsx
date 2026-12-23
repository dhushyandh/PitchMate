import {useCallback,useEffect,useState} from 'react';
import {Stack} from 'expo-router';
import {useFonts} from 'expo-font';
import {PlusJakartaSans_400Regular} from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import {PlusJakartaSans_600SemiBold} from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import {PlusJakartaSans_800ExtraBold} from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import * as SplashScreen from 'expo-splash-screen';
import {CloudProvider} from '../lib/cloud';
import {BackupProvider} from '../lib/backup';
import {DataProvider} from '../lib/data';
import {ThemeProvider,useTheme} from '../lib/theme';
import {FeedbackProvider} from '../components/Feedback';
import {ShareStudioProvider} from '../lib/share-studio';
import {installNavigationGuard} from '../lib/nav-guard';
import {AnimatedSplash} from '../components/AnimatedSplash';

installNavigationGuard();
void SplashScreen.preventAutoHideAsync().catch(()=>{});
SplashScreen.setOptions({duration:320,fade:true});

function RootStack(){
  const {palette}=useTheme();
  return <Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:palette.bg}}}/>;
}

export default function Root(){
  const [loaded,error]=useFonts({PlusJakartaSans_400Regular,PlusJakartaSans_600SemiBold,PlusJakartaSans_800ExtraBold});
  const [splashDone,setSplashDone]=useState(false);
  const finishSplash=useCallback(()=>setSplashDone(true),[]);
  useEffect(()=>{if(loaded||error)void SplashScreen.hideAsync().catch(()=>{})},[loaded,error]);
  if(!loaded&&!error)return null;
  return (
    <CloudProvider>
      <DataProvider>
        <ThemeProvider>
          <BackupProvider>
            <FeedbackProvider>
              <ShareStudioProvider>
                <RootStack/>
                {!splashDone&&<AnimatedSplash onFinish={finishSplash}/>}
              </ShareStudioProvider>
            </FeedbackProvider>
          </BackupProvider>
        </ThemeProvider>
      </DataProvider>
    </CloudProvider>
  );
}
