import '../lib/monitoring';
import {recoveryBuild} from '../lib/build-mode';
import {useState} from 'react';
import {RescueStart} from '../components/RescueStart';
import {RecoveryBoundary} from '../components/RecoveryBoundary';
import {SeamReveal} from '../components/SeamReveal';
import {View} from 'react-native';
import {Stack} from 'expo-router';
import {useFonts} from 'expo-font';
import {PlusJakartaSans_400Regular} from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import {PlusJakartaSans_600SemiBold} from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import {PlusJakartaSans_800ExtraBold} from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import * as SplashScreen from 'expo-splash-screen';
import {CloudProvider} from '../lib/cloud';
import {CapabilityProvider} from '../lib/capabilities';
import {BackupProvider} from '../lib/backup';
import {DataProvider} from '../lib/data';
import {ThemeProvider,useTheme} from '../lib/theme';
import {FeedbackProvider} from '../components/Feedback';
import {ShareStudioProvider} from '../lib/share-studio';
import {installNavigationGuard} from '../lib/nav-guard';

installNavigationGuard();
void SplashScreen.preventAutoHideAsync().catch(()=>{});
SplashScreen.setOptions({duration:0,fade:false});

function onRootLayout(){
  void SplashScreen.hideAsync().catch(()=>{});
}

function RootStack(){
  const {palette}=useTheme();
  return <Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:palette.bg}}}/>;
}

export default function Root(){
  const [rescue,setRescue]=useState(recoveryBuild);
  if(rescue)return <View style={{flex:1}} onLayout={onRootLayout}><RescueStart start={()=>setRescue(false)}/></View>;
  return <Application/>;
}
function Application(){
  const [loaded,error]=useFonts({PlusJakartaSans_400Regular,PlusJakartaSans_600SemiBold,PlusJakartaSans_800ExtraBold});
  if(!loaded&&!error)return null;
  return (
    <View style={{flex:1}} onLayout={onRootLayout}>
      <CloudProvider>
        <CapabilityProvider>
        <DataProvider>
          <RecoveryBoundary><ThemeProvider>
            <BackupProvider>
              <FeedbackProvider>
                <ShareStudioProvider>
                  <RootStack/>
                </ShareStudioProvider>
              </FeedbackProvider>
            </BackupProvider>
          </ThemeProvider></RecoveryBoundary>
        </DataProvider>
        </CapabilityProvider>
      </CloudProvider>
      {!error && <SeamReveal/>}
    </View>
  );
}
